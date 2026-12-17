import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  LOCK_ACCOUNT_FOR_ERASURE_SQL,
  SUBSCRIPTION_STATUSES_BLOCKING_DELETION,
} from '../../../shared/constants/account-deletion.constants';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { MESSAGES } from '../../../shared/constants/messages';
import {
  ConflictException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { SubscriptionStatus } from '../../subscription/enums/subscription-status.enum';
import { USER_ERASURE_STEPS } from '../constants/user-erasure-steps.constants';
import {
  ErasedAccount,
  ErasedAccountFiles,
  LockedAccountRow,
} from '../interfaces/user-erasure.interface';

/**
 * Removes an account's rows in one transaction (`docs/specs/gdpr-readiness.md`
 * §7–8): personal rows are deleted, payment rows are anonymised. Files in S3
 * are only listed here; the caller deletes them after the commit.
 */
@Injectable()
export class UserErasureService {
  private readonly logger = new Logger(UserErasureService.name);

  constructor(private readonly dataSource: DataSource) {}

  /**
   * 409 CANCEL_PRO_FIRST while Pro renews or retries a payment. Checked
   * before anything is cancelled at Creem, and again inside the erasure.
   */
  assertDeletable(userId: string): Promise<void> {
    return this.assertNoRenewingPro(this.dataSource.manager, userId);
  }

  /** Refuses (409 CANCEL_PRO_FIRST) while Pro renews or retries a payment. */
  async eraseAccount(userId: string): Promise<ErasedAccount> {
    const erased = await this.dataSource.transaction(async (manager) => {
      const account = await this.lockAccount(manager, userId);
      await this.assertNoRenewingPro(manager, userId);
      const forfeitedProEndsOn = await this.findForfeitedProEnd(
        manager,
        userId,
      );
      const files = await this.listStoredFiles(manager, userId);
      const rowCounts = await this.runErasureSteps(manager, userId);
      return {
        userId,
        email: account.email,
        fullName: account.full_name,
        forfeitedProEndsOn,
        files,
        rowCounts,
      };
    });

    this.logger.log(
      JSON.stringify({
        event: 'user_erasure.completed',
        userId,
        erasedAt: new Date().toISOString(),
        rowCounts: erased.rowCounts,
      }),
    );
    return erased;
  }

  private async lockAccount(
    manager: EntityManager,
    userId: string,
  ): Promise<LockedAccountRow> {
    const rows: LockedAccountRow[] = await manager.query(
      LOCK_ACCOUNT_FOR_ERASURE_SQL,
      [userId],
    );
    if (!rows.length) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }
    return rows[0];
  }

  private async assertNoRenewingPro(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    const rows: unknown[] = await manager.query(
      'SELECT 1 FROM user_subscriptions WHERE user_id = $1 AND status = ANY($2::user_subscriptions_status_enum[]) LIMIT 1',
      [userId, [...SUBSCRIPTION_STATUSES_BLOCKING_DELETION]],
    );
    if (rows.length) {
      throw new ConflictException(
        MESSAGES.CANCEL_PRO_FIRST,
        ERROR_CODES.CANCEL_PRO_FIRST,
      );
    }
  }

  private async findForfeitedProEnd(
    manager: EntityManager,
    userId: string,
  ): Promise<Date | null> {
    const rows: { ends_at: Date | null }[] = await manager.query(
      'SELECT max(ends_at) AS ends_at FROM user_subscriptions WHERE user_id = $1 AND status = $2 AND ends_at > now()',
      [userId, SubscriptionStatus.SCHEDULED_CANCEL],
    );
    return rows[0]?.ends_at ?? null;
  }

  private async listStoredFiles(
    manager: EntityManager,
    userId: string,
  ): Promise<ErasedAccountFiles> {
    const resumes: { url: string }[] = await manager.query(
      'SELECT "s3Url" AS url FROM user_resumes WHERE user_id = $1 AND "s3Url" IS NOT NULL',
      [userId],
    );
    const pdfs: { key: string }[] = await manager.query(
      // The AI's PDF and the user's version of it (J6).
      'SELECT key FROM resume_generations, unnest(ARRAY[pdf_s3_key, effective_pdf_s3_key]) AS key WHERE (user_id = $1::text OR "userId" = $1::uuid) AND key IS NOT NULL',
      [userId],
    );
    return {
      uploadedResumeUrls: resumes.map((row) => row.url),
      tailoredPdfKeys: pdfs.map((row) => row.key),
    };
  }

  private async runErasureSteps(
    manager: EntityManager,
    userId: string,
  ): Promise<Record<string, number>> {
    const rowCounts: Record<string, number> = {};
    for (const step of USER_ERASURE_STEPS) {
      // Postgres returns [rows, affectedCount] for DELETE and UPDATE.
      const outcome: [unknown[], number] = await manager.query(step.sql, [
        userId,
      ]);
      rowCounts[step.table] = outcome[1] ?? 0;
    }
    return rowCounts;
  }
}

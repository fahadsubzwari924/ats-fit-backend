import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ResumeReplacementAudit } from '../../../database/entities/resume-replacement-audit.entity';
import { TooManyRequestsException } from '../../../shared/exceptions/custom-http-exceptions';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import {
  ResumeReplacementErrorCode,
  ResumeReplacementKind,
} from '../../../shared/enums/resume-replacement.enum';
import {
  startOfNextUtcDay,
  startOfUtcDay,
} from '../../../shared/utils/utc-day.util';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import {
  ResumeReadingRetryAllowance,
  ResumeReadingRetryClaim,
} from '../interfaces/onboarding-resume.interface';

const LIMIT = RESUME_REPLACEMENT.READING_RETRY_DAILY_LIMIT;

/**
 * At most 5 retries of a failed read per user per UTC day. Each retry is a
 * `reading_retry` row in resume_replacement_audit (same table as the
 * onboarding change cap); a retry that never ran is marked not succeeded
 * and so is not counted.
 */
@Injectable()
export class ResumeReadingRetryLimitService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditRepo: ResumeReplacementAuditRepository,
  ) {}

  /** Counts one retry under a lock on the user row, or refuses with 429. */
  claim(userId: string, extractId: string): Promise<ResumeReadingRetryClaim> {
    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        userId,
      ]);
      const used = await this.auditRepo.countSucceededByKindSince(
        userId,
        ResumeReplacementKind.READING_RETRY,
        startOfUtcDay(now),
        manager,
      );
      if (used >= LIMIT) {
        throw new TooManyRequestsException<ResumeReadingRetryAllowance>(
          `You can try reading your resume again ${LIMIT} times a day. Try again tomorrow or upload a different file.`,
          ResumeReplacementErrorCode.RESUME_READING_RETRY_LIMIT_REACHED,
          undefined,
          this.allowanceOf(used, now),
        );
      }
      const audit = await manager.save(
        manager.create(ResumeReplacementAudit, {
          userId,
          kind: ResumeReplacementKind.READING_RETRY,
          succeeded: true,
          newExtractId: extractId,
        }),
      );
      return { auditId: audit.id, retries: this.allowanceOf(used + 1, now) };
    });
  }

  /** The retry did not run (not failed, or not queued): don't count it. */
  async release(auditId: string, failureCode: string): Promise<void> {
    await this.auditRepo
      .recordOutcome(auditId, {
        succeeded: false,
        failureCode,
        newExtractId: null,
      })
      .catch(() => undefined);
  }

  private allowanceOf(used: number, now: Date): ResumeReadingRetryAllowance {
    return {
      limit: LIMIT,
      remaining: Math.max(LIMIT - used, 0),
      resetsAt: startOfNextUtcDay(now).toISOString(),
    };
  }
}

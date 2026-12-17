import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { ResumeReplacementAudit } from '../../../database/entities/resume-replacement-audit.entity';
import { TooManyRequestsException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { PROFILE_QUESTIONS_REGENERATE_DAILY_LIMIT } from '../../../shared/constants/resume-tailoring.constants';
import { ResumeReplacementKind } from '../../../shared/enums/resume-replacement.enum';
import {
  startOfNextUtcDay,
  startOfUtcDay,
} from '../../../shared/utils/utc-day.util';
import {
  ProfileQuestionsRegenerateAllowance,
  ProfileQuestionsRegenerateClaim,
} from '../interfaces/profile-questions-regeneration.interface';

const LIMIT = PROFILE_QUESTIONS_REGENERATE_DAILY_LIMIT;
const KIND = ResumeReplacementKind.QUESTIONS_REGENERATE;

/**
 * At most 3 question regenerations per user per UTC day (O7): each one is an
 * AI call we pay for, and a failure that repeats is unlikely to pass on the
 * fourth try. Counted as `questions_regenerate` rows in
 * resume_replacement_audit, like the read retry cap; a regeneration that
 * never ran is marked not succeeded and so is not counted.
 */
@Injectable()
export class ProfileQuestionsRegenerateLimitService {
  constructor(
    @InjectRepository(ResumeReplacementAudit)
    private readonly auditRepository: Repository<ResumeReplacementAudit>,
  ) {}

  /** Counts one regeneration under a lock on the user row, or 429. */
  claim(
    userId: string,
    extractId: string,
  ): Promise<ProfileQuestionsRegenerateClaim> {
    const now = new Date();
    return this.auditRepository.manager.transaction(async (manager) => {
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
        userId,
      ]);
      const used = await manager.count(ResumeReplacementAudit, {
        where: {
          userId,
          kind: KIND,
          succeeded: true,
          attemptedAt: MoreThanOrEqual(startOfUtcDay(now)),
        },
      });
      if (used >= LIMIT) {
        throw new TooManyRequestsException<ProfileQuestionsRegenerateAllowance>(
          `You can ask for new questions ${LIMIT} times a day. Try again tomorrow.`,
          ERROR_CODES.PROFILE_QUESTIONS_REGENERATE_LIMIT_REACHED,
          undefined,
          this.allowanceOf(used, now),
        );
      }
      const audit = await manager.save(
        manager.create(ResumeReplacementAudit, {
          userId,
          kind: KIND,
          succeeded: true,
          newExtractId: extractId,
        }),
      );
      return {
        auditId: audit.id,
        regenerations: this.allowanceOf(used + 1, now),
      };
    });
  }

  /** The regeneration did not run: don't count it. */
  async release(auditId: string, failureCode: string): Promise<void> {
    await this.auditRepository
      .update({ id: auditId }, { succeeded: false, failureCode })
      .catch(() => undefined);
  }

  private allowanceOf(
    used: number,
    now: Date,
  ): ProfileQuestionsRegenerateAllowance {
    return {
      limit: LIMIT,
      remaining: Math.max(LIMIT - used, 0),
      resetsAt: startOfNextUtcDay(now).toISOString(),
    };
  }
}

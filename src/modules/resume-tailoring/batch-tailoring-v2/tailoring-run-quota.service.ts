import { Injectable, Logger } from '@nestjs/common';
import { RateLimitService } from '../../rate-limit/rate-limit.service';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import { ForbiddenException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import type { RateLimitResult } from '../../rate-limit/rate-limit.service';
import { TAILORING_RUN_FREE_MAX_JOBS } from './constants/tailoring-runs.constants';

/**
 * Who may start (or retry) tailoring, checked before anything is saved or
 * queued:
 * - more than one job at a time needs Pro (was `PremiumUserGuard`);
 * - the jobs must fit in the monthly tailored-resume pool (each completed
 *   resume uses one; failed jobs use none);
 * - a run of 2–3 jobs is a batch run and needs one of Pro's monthly batch
 *   runs ("Batch runs 3/10" in `/users/me` credits), as batch v2 did.
 */
@Injectable()
export class TailoringRunQuotaService {
  private readonly logger = new Logger(TailoringRunQuotaService.name);

  constructor(private readonly rateLimitService: RateLimitService) {}

  async assertCanTailor(
    userContext: AuthUserContext,
    jobCount: number,
  ): Promise<void> {
    if (jobCount > TAILORING_RUN_FREE_MAX_JOBS && !userContext.isPremium) {
      throw new ForbiddenException(
        'Tailoring more than one job at a time needs Pro',
        ERROR_CODES.PREMIUM_REQUIRED,
      );
    }

    const resumes = await this.rateLimitService.checkRateLimit(
      userContext,
      FeatureType.RESUME_GENERATION,
    );
    if (resumes.currentUsage + jobCount > resumes.limit) {
      throw this.limitReached(
        `This would go over your monthly tailored-resume limit: ${resumes.remaining} of ${resumes.limit} left, ${jobCount} asked for.`,
        FeatureType.RESUME_GENERATION,
        resumes,
      );
    }

    if (this.isBatchRun(jobCount)) {
      const batchRuns = await this.rateLimitService.checkRateLimit(
        userContext,
        FeatureType.RESUME_BATCH_GENERATION,
      );
      if (!batchRuns.allowed) {
        throw this.limitReached(
          `You have used all ${batchRuns.limit} batch runs this month.`,
          FeatureType.RESUME_BATCH_GENERATION,
          batchRuns,
        );
      }
    }
  }

  /**
   * One batch run used by a queued run of 2–3 jobs. The run is already
   * queued, so a failed count is logged, never thrown.
   */
  async recordBatchRun(
    userContext: AuthUserContext,
    jobCount: number,
    runId: string,
  ): Promise<void> {
    if (!this.isBatchRun(jobCount)) return;
    try {
      await this.rateLimitService.recordUsage(
        userContext,
        FeatureType.RESUME_BATCH_GENERATION,
      );
    } catch (recordError) {
      this.logger.error(
        `Failed to record RESUME_BATCH_GENERATION usage for run ${runId}`,
        recordError instanceof Error ? recordError.stack : recordError,
      );
    }
  }

  private isBatchRun(jobCount: number): boolean {
    return jobCount > TAILORING_RUN_FREE_MAX_JOBS;
  }

  private limitReached(
    message: string,
    feature: FeatureType,
    usage: RateLimitResult,
  ): ForbiddenException {
    return new ForbiddenException(
      message,
      ERROR_CODES.RATE_LIMIT_EXCEEDED,
      undefined,
      {
        feature,
        currentUsage: usage.currentUsage,
        limit: usage.limit,
        remaining: usage.remaining,
        resetDate: usage.resetDate,
      },
    );
  }
}

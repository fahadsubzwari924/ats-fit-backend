import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { ResumeGenerationOrchestratorService } from '../../resume-tailoring/services/resume-generation-orchestrator.service';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { JobRelevanceSkipReason } from '../../job-relevance/enums/job-relevance-skip-reason.enum';
import type { JobRelevanceResult } from '../../job-relevance/interfaces/job-relevance.interface';
import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';
import { FitUnavailableReason } from '../enums/fit-unavailable-reason.enum';
import type { JobFitOutcome } from '../interfaces/job-fit-outcome.interface';

const SKIP_REASON_TO_FIT_UNAVAILABLE: Partial<
  Record<JobRelevanceSkipReason, FitUnavailableReason>
> = {
  [JobRelevanceSkipReason.QUOTA_EXHAUSTED]: FitUnavailableReason.LIMIT_REACHED,
  [JobRelevanceSkipReason.NO_PROFILE]: FitUnavailableReason.NO_RESUME,
  [JobRelevanceSkipReason.EMPTY_PROFILE]: FitUnavailableReason.NO_RESUME,
};

/**
 * Runs the fit check for a saved job and stores it on the row.
 *
 * Reuses the `/resume-tailoring/relevance` path (same cache, same per-plan
 * fit-check limit inside `JobRelevanceService`). Never throws for a failed
 * or limited check: the job is already saved, so the outcome carries
 * `fit: null` and a reason instead.
 */
@Injectable()
export class JobFitService {
  private readonly logger = new Logger(JobFitService.name);

  constructor(
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
    private readonly orchestrator: ResumeGenerationOrchestratorService,
  ) {}

  /** Checks the fit and, when it ran, saves it on `job` (mutated in place). */
  async checkAndSaveFit(
    job: JobApplication,
    userContext: UserContext,
  ): Promise<JobFitOutcome> {
    const relevance = await this.scoreJob(job, userContext);
    if (!relevance) {
      return {
        fit: null,
        fitUnavailableReason: FitUnavailableReason.FAILED,
        fitCheckUsed: false,
        fitChecksRemaining: null,
      };
    }

    const { fitCheckUsed, fitChecksRemaining, ...fit } = relevance;
    const usage = {
      fitCheckUsed: fitCheckUsed ?? false,
      fitChecksRemaining: fitChecksRemaining ?? null,
    };

    if (fit.verdict === JobRelevanceVerdict.UNAVAILABLE) {
      return {
        fit: null,
        fitUnavailableReason:
          SKIP_REASON_TO_FIT_UNAVAILABLE[fit.unavailableReason] ??
          FitUnavailableReason.FAILED,
        ...usage,
      };
    }

    await this.saveFit(job, fit);
    return { fit, ...usage };
  }

  private async scoreJob(
    job: JobApplication,
    userContext: UserContext,
  ): Promise<JobRelevanceResult | null> {
    try {
      return await this.orchestrator.checkRelevanceOnly({
        jobDescription: job.job_description,
        jobPosition: job.job_position,
        companyName: job.company_name,
        // Not used by the relevance-only path; the input type requires it.
        templateId: '',
        userContext,
        acknowledgeLowFit: false,
      });
    } catch (error) {
      this.logger.error(
        `Fit check failed for job ${job.id}`,
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }

  /**
   * A failed write is logged, not thrown: the fit is still valid for this
   * response and can be re-checked later (a cache hit, no extra fit check).
   */
  private async saveFit(
    job: JobApplication,
    fit: JobRelevanceResult,
  ): Promise<void> {
    const fitCheckedAt = new Date();
    try {
      await this.jobApplicationRepository.update(
        { id: job.id },
        { fit_result: fit, fit_checked_at: fitCheckedAt },
      );
      job.fit_result = fit;
      job.fit_checked_at = fitCheckedAt;
    } catch (error) {
      this.logger.error(
        `Failed to save fit result for job ${job.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

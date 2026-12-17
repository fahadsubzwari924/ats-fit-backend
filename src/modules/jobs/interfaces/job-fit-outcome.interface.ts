import type { JobApplication } from '../../../database/entities/job-application.entity';
import type { JobRelevanceResult } from '../../job-relevance/interfaces/job-relevance.interface';
import type { FitUnavailableReason } from '../enums/fit-unavailable-reason.enum';
import type { JobDetailsStatus } from './job-details-status.interface';

/** Result of one fit check for a job. `fit` is null when it could not run. */
export interface JobFitOutcome {
  fit: JobRelevanceResult | null;
  fitUnavailableReason?: FitUnavailableReason;
  fitCheckUsed: boolean;
  /** Fit checks left this month; null when unknown (the check errored). */
  fitChecksRemaining: number | null;
}

/**
 * A saved job together with its latest fit-check outcome and whether its
 * position / company came from the description or still need the user.
 */
export interface JobWithFit extends JobFitOutcome, JobDetailsStatus {
  job: JobApplication;
}

import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';

/** A job row created for a run, and the job it tailors for. */
export interface EnqueuedRunJob {
  id: string;
  jobApplicationId: string | null;
}

export interface EnqueuedBatch {
  kind: 'enqueued';
  batchId: string;
  totalJobs: number;
  jobs: EnqueuedRunJob[];
}

export interface BatchLowFitWarning {
  kind: 'low_fit_warning';
  jobs: Array<{ jobIndex: number; relevance: JobRelevanceResult }>;
}

export type BatchEnqueueOutcome = EnqueuedBatch | BatchLowFitWarning;

export interface RetryFailedJobOptions {
  /**
   * Take the job out of the run's failed count and set the run running
   * again (tailoring runs, J4). Batch v2 keeps its monotonic counters.
   */
  reopenRun?: boolean;
}

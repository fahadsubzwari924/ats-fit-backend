import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';
import type { UserContext as AuthUserContext } from '../../../auth/types/user-context.type';
import type { TailoringRunJobDto } from '../dto/create-tailoring-run.dto';
import type { EnqueuedRunJob } from './batch-enqueue.interface';

/** A run job ready to queue: every job has its job application. */
export interface ResolvedRunJob {
  jobApplicationId: string;
  jobPosition: string;
  companyName: string;
  jobDescription: string;
}

export interface CreateTailoringRunInput {
  userContext: AuthUserContext;
  jobs: TailoringRunJobDto[];
  templateId: string;
  acknowledgeLowFit: boolean;
}

export interface TailoringRunCreated {
  kind: 'enqueued';
  runId: string;
  jobs: EnqueuedRunJob[];
}

export interface TailoringRunLowFitWarning {
  kind: 'low_fit_warning';
  /**
   * Every job of the request with its fit. Pasted jobs were saved, so the
   * client resends `{jobApplicationId}` with `acknowledgeLowFit: true`.
   */
  jobs: Array<{
    jobIndex: number;
    jobApplicationId: string;
    relevance: JobRelevanceResult;
  }>;
}

export type CreateTailoringRunOutcome =
  | TailoringRunCreated
  | TailoringRunLowFitWarning;

import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { BatchJobState } from '../../../database/entities/batch-tailoring-job.entity';
import type { WorkMode } from '../../job-application/enums/work-mode.enum';
import type { InterviewStage } from '../../job-application/enums/interview-stage.enum';
import type { InterviewOutcome } from '../../job-application/enums/interview-outcome.enum';
import type { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import type { JobStage } from '../enums/job-stage.enum';
import type { JobNextStepKind } from '../enums/job-next-step-kind.enum';

export interface JobFitSummary {
  score: number;
  verdict: JobRelevanceVerdict;
}

/** Whole numbers. `before`/`delta` are null for generations without a before score. */
export interface JobMatchScore {
  before: number | null;
  after: number;
  delta: number | null;
}

export interface JobLatestGeneration {
  id: string;
  createdAt: Date;
  templateId: string | null;
  matchScore: JobMatchScore | null;
  hasCoverLetter: boolean;
}

export interface JobNextInterview {
  id: string;
  stage: InterviewStage;
  scheduledAt: Date;
  interviewerName: string | null;
}

export interface JobLastInterview {
  stage: InterviewStage;
  at: Date;
  outcome: InterviewOutcome;
}

/** Interview summary of one job: next upcoming and last past interview. */
export interface JobInterviewSummary {
  next: JobNextInterview | null;
  last: JobLastInterview | null;
}

export interface JobActiveRun {
  batchJobId: string;
  status: BatchJobState;
}

export interface JobNextStep {
  kind: JobNextStepKind;
  dueAt?: Date;
}

export interface JobListItem {
  id: string;
  jobPosition: string;
  companyName: string;
  jobUrl: string | null;
  workMode: WorkMode | null;
  location: string | null;
  status: ApplicationStatus;
  stage: JobStage;
  createdAt: Date;
  updatedAt: Date;
  appliedAt: Date | null;
  followUpDate: Date | null;
  decisionDeadline: Date | null;
  archivedAt: Date | null;
  fit: JobFitSummary | null;
  latestGeneration: JobLatestGeneration | null;
  nextInterview: JobNextInterview | null;
  lastInterview: JobLastInterview | null;
  activeRun: JobActiveRun | null;
  needsYou: boolean;
  nextStep: JobNextStep;
  nextStepAt: Date | null;
}

export interface JobListStats {
  byStatus: Record<ApplicationStatus, number>;
  byStage: Record<JobStage, number>;
  needsYouCount: number;
}

export interface JobListPage {
  items: JobListItem[];
  total: number;
  stats: JobListStats;
}

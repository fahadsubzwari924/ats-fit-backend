import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { BatchJobState } from '../../../database/entities/batch-tailoring-job.entity';
import type { TailoringStage } from '../../resume-tailoring/enums/tailoring-stage.enum';
import type { WorkMode } from '../../job-application/enums/work-mode.enum';
import type { InterviewStage } from '../../job-application/enums/interview-stage.enum';
import type { InterviewOutcome } from '../../job-application/enums/interview-outcome.enum';
import type { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import type { JobRelevanceEngine } from '../../job-relevance/enums/job-relevance-engine.enum';
import type { JobRelevanceDimensionLabel } from '../../job-relevance/enums/job-relevance-dimension-label.enum';

/**
 * Light projection of one job (no big text columns) with its latest
 * generation joined through `job_applications.resume_generation_id`.
 */
export interface JobListRow {
  id: string;
  jobPosition: string;
  companyName: string;
  jobUrl: string | null;
  workMode: WorkMode | null;
  location: string | null;
  status: ApplicationStatus;
  createdAt: Date;
  updatedAt: Date;
  appliedAt: Date | null;
  followUpDate: Date | null;
  decisionDeadline: Date | null;
  applicationDeadline: Date | null;
  archivedAt: Date | null;
  fitScore: number | null;
  fitVerdict: JobRelevanceVerdict | null;
  /** Stored fit's engine and tech-stack label: they decide its band too. */
  fitEngine: JobRelevanceEngine | null;
  fitTechStackLabel: JobRelevanceDimensionLabel | null;
  generationId: string | null;
  generationCreatedAt: Date | null;
  generationTemplateId: string | null;
  matchScoreBefore: number | null;
  matchScoreAfter: number | null;
  hasCoverLetter: boolean | null;
  pdfDownloadedAt: Date | null;
  coverLetterGeneratedAt: Date | null;
  coverLetterDownloadedAt: Date | null;
}

/** One interview of a job: the next upcoming one or the last past one. */
export interface JobInterviewRow {
  id: string;
  jobApplicationId: string;
  stage: InterviewStage;
  outcome: InterviewOutcome;
  scheduledAt: Date | null;
  happenedAt: Date | null;
  interviewerName: string | null;
  reminderAt: Date | null;
  isUpcoming: boolean;
}

/** An in-progress batch v2 tailoring job attached to a job. */
export interface JobActiveRunRow {
  jobApplicationId: string;
  batchJobId: string;
  runId: string;
  state: BatchJobState;
  stage: TailoringStage | null;
}

/** The earliest due reminder among a job's upcoming interviews. */
export interface JobDueReminderRow {
  jobApplicationId: string;
  interviewId: string;
  scheduledAt: Date;
  reminderAt: Date;
}

/** The newest note of a job with the job's note count. */
export interface JobNoteRow {
  jobApplicationId: string;
  id: string;
  body: string;
  isTruncated: boolean;
  createdAt: Date;
  notesCount: number;
}

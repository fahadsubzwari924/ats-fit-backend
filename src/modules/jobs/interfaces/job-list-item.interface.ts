import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { BatchJobState } from '../../../database/entities/batch-tailoring-job.entity';
import type { TailoringStage } from '../../resume-tailoring/enums/tailoring-stage.enum';
import type { WorkMode } from '../../job-application/enums/work-mode.enum';
import type { InterviewStage } from '../../job-application/enums/interview-stage.enum';
import type { InterviewOutcome } from '../../job-application/enums/interview-outcome.enum';
import type { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import type { ScoreBandInfo } from '../../../shared/interfaces/score-band.interface';
import type { WholeMatchScore } from '../../../shared/interfaces/whole-match-score.interface';
import type { JobStage } from '../enums/job-stage.enum';
import type { JobNextStepKind } from '../enums/job-next-step-kind.enum';

/** `band` / `bandLabel` from the shared fit-band function; `verdict` derived from it. */
export interface JobFitSummary extends ScoreBandInfo {
  score: number;
  verdict: JobRelevanceVerdict;
}

/** Whole numbers with the band of `after`; see `WholeMatchScore`. */
export type JobMatchScore = WholeMatchScore;

export interface JobLatestGeneration {
  id: string;
  createdAt: Date;
  templateId: string | null;
  matchScore: JobMatchScore | null;
  hasCoverLetter: boolean;
  /** First download of the tailored PDF ("ready" since then, Q16); null if never. */
  pdfDownloadedAt: Date | null;
  /** When its cover letter was written ("Written Wed 26 Nov"); null if none or unknown. */
  coverLetterGeneratedAt: Date | null;
  /** First download of the cover letter PDF (Q16); null if never. */
  coverLetterDownloadedAt: Date | null;
}

export interface JobNextInterview {
  id: string;
  stage: InterviewStage;
  scheduledAt: Date;
  interviewerName: string | null;
  /** When Home reminds the user (default: day before, 09:00 UTC). */
  reminderAt: Date | null;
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

/** The newest note, cut to `LATEST_NOTE_PREVIEW_LENGTH` characters. */
export interface JobLatestNote {
  id: string;
  body: string;
  isTruncated: boolean;
  createdAt: Date;
}

export interface JobNoteSummary {
  count: number;
  latest: JobLatestNote | null;
}

export interface JobActiveRun {
  batchJobId: string;
  /** The tailoring run (`GET /resume-tailoring/runs/:runId`). */
  runId: string;
  status: BatchJobState;
  /** Named step (J4); null while queued. */
  stage: TailoringStage | null;
  step: number;
  steps: number;
}

/** An upcoming interview whose reminder time has come. */
export interface JobDueInterviewReminder {
  interviewId: string;
  scheduledAt: Date;
  reminderAt: Date;
}

export interface JobNextStep {
  kind: JobNextStepKind;
  dueAt?: Date;
  /** prepare_interview: the interview the step is about. */
  interviewId?: string;
  /** prepare_interview only, when the interview has a reminder. */
  reminderAt?: Date;
  /** prepare_interview only: the reminder time has come ("Interview tomorrow"). */
  reminderDue?: boolean;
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
  notesCount: number;
  latestNote: JobLatestNote | null;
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

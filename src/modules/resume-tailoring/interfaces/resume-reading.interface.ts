import {
  ResumeReadingFailureReason,
  ResumeReadingStage,
  ResumeReadingStageStatus,
} from '../enums/resume-reading.enum';

/** Start and end (ISO strings) of one reading step. */
export interface ResumeReadingStepTimes {
  startedAt: string;
  completedAt?: string;
}

export type ResumeReadingTimeline = Partial<
  Record<ResumeReadingStage, ResumeReadingStepTimes>
>;

/** What the extraction processor keeps in `queue_messages.metadata`. */
export interface ResumeReadingMetadata {
  stage?: ResumeReadingStage | null;
  stageStartedAt?: string | null;
  stageTimeline?: ResumeReadingTimeline;
  failureReason?: ResumeReadingFailureReason | null;
}

export interface ResumeReadingStepView {
  name: ResumeReadingStage;
  status: ResumeReadingStageStatus;
  /** Set once the step is done. */
  durationMs: number | null;
}

/** Reading progress of the active resume, for polling screens. */
export interface ResumeReadingProgress {
  extractId: string | null;
  /** Current step, `done` when finished, null while still queued. */
  processingStage: ResumeReadingStage | null;
  stages: ResumeReadingStepView[];
  startedAt: Date | null;
  completedAt: Date | null;
  /** Whole read including question generation; null until finished. */
  totalDurationMs: number | null;
  failureReason: ResumeReadingFailureReason | null;
  /** True only when no retry is left (Bull's last attempt failed). */
  isFinalFailure: boolean;
}

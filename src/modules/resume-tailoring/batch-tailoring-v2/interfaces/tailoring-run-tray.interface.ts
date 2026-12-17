import type {
  ResumeReadingFailureReason,
  ResumeReadingStage,
} from '../../enums/resume-reading.enum';
import type { SnapshotEvent } from './batch-sse-event.interface';

/** A tailoring run in the jobs tray: the run snapshot plus its kind. */
export interface TailoringRunTrayItem extends SnapshotEvent {
  kind: 'tailoring';
  /** The run id (same as `runId`). */
  id: string;
}

export type ResumeReadTrayStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed';

/** A resume being read (upload or replace) in the jobs tray. */
export interface ResumeReadTrayItem {
  kind: 'resume_read';
  /** Queue message id; also what `POST /runs/:id/dismiss` takes. */
  id: string;
  /** The extract being read (`GET /users/resume-profile-status`). */
  extractId: string | null;
  fileName: string | null;
  status: ResumeReadTrayStatus;
  /** `reading_file` → `finding_roles` → `spotting_lines` → `done`. */
  stage: ResumeReadingStage | null;
  step: number;
  steps: number;
  stageStartedAt: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  failureReason: ResumeReadingFailureReason | null;
}

/**
 * A cover letter being written (L2). Only shown while writing: once ready
 * or failed it leaves the tray, and the letter tab shows it.
 */
export interface CoverLetterTrayItem {
  kind: 'cover_letter';
  /** The generation id (the letter's GET / POST id). */
  id: string;
  generationId: string;
  jobApplicationId: string | null;
  jobPosition: string | null;
  companyName: string | null;
  status: 'processing';
  createdAt: string;
  startedAt: string;
}

export type TrayItem =
  | TailoringRunTrayItem
  | ResumeReadTrayItem
  | CoverLetterTrayItem;

export interface TrayList {
  /** Newest first. */
  items: TrayItem[];
  /** Items still queued or running (the tray badge). */
  activeCount: number;
}

export interface TrayListOptions {
  activeOnly: boolean;
  sinceMs: number;
}

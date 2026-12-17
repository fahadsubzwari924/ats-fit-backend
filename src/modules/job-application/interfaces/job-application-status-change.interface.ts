import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { IJobApplicationStatusHistoryEntry } from './job-application-status-history.interface';
import type { StatusUndoRefusal } from '../enums/status-undo-refusal.enum';

/** Validated `PATCH /job-applications/:id/status` body. */
export interface IJobApplicationStatusChange {
  status: ApplicationStatus;
  /** ISO date the user picked; defaults to now when moving to applied. */
  applied_at?: string;
  /** ISO date, null clears it, absent keeps the stored one. */
  follow_up_date?: string | null;
}

/** Which history entry an undo removes, or why there is none. */
export type StatusUndoDecision =
  | {
      canUndo: true;
      entryIndex: number;
      entry: IJobApplicationStatusHistoryEntry;
    }
  | { canUndo: false; refusal: StatusUndoRefusal };

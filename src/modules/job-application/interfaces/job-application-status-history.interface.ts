import type { ApplicationStatus } from '../../../database/entities/job-application.entity';

/**
 * Dates a status change replaced, kept on its history entry so the change
 * can be undone (T1). ISO strings; null when the row had no date.
 */
export interface IStatusChangeUndoSnapshot {
  applied_at: string | null;
  follow_up_date: string | null;
}

export interface IJobApplicationStatusHistoryEntry {
  /** Set on entries written since T1; older entries have none. */
  id?: string;
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  /** When the change was recorded (server time). */
  changed_at: string;
  /**
   * When the change happened for the user, e.g. the chosen applied date, so
   * the timeline says "Applied Thu 27 Nov" even when clicked later. Falls
   * back to `changed_at` when absent.
   */
  effective_at?: string;
  changed_by_user_id?: string;
  note?: string;
  /** Present on status changes that can be undone. */
  undo?: IStatusChangeUndoSnapshot;
}

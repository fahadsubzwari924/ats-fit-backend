import type {
  JobApplication,
  ApplicationStatus,
} from '../../../database/entities/job-application.entity';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';
import {
  appendUndoableStatusChange,
  buildStatusChangeEntry,
  resolveStatusEffectiveAt,
} from '../utils/status-history-entry.builder';

/**
 * Appends a status change made through `PUT /job-applications/:id`. The
 * entry carries `effective_at` (the resulting applied date for a move to
 * applied) and the replaced dates, like `PATCH …/status`, so the timeline
 * reads the same and the change can be undone.
 */
export function appendStatusHistoryIfChanged(
  previous: JobApplication,
  incomingStatus: ApplicationStatus | undefined,
  changedByUserId: string | undefined,
  resultingAppliedAt?: Date | null,
): IJobApplicationStatusHistoryEntry[] {
  const existing = previous.status_history ?? [];
  if (!incomingStatus || incomingStatus === previous.status) {
    return existing;
  }
  const now = new Date();
  const entry = buildStatusChangeEntry(
    previous,
    incomingStatus,
    changedByUserId,
    resolveStatusEffectiveAt(incomingStatus, resultingAppliedAt, now),
    now,
  );
  return appendUndoableStatusChange(existing, entry);
}

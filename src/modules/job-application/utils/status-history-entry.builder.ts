import { randomUUID } from 'crypto';
import {
  ApplicationStatus,
  type JobApplication,
} from '../../../database/entities/job-application.entity';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';

function toIsoOrNull(date: Date | string | null | undefined): string | null {
  if (!date) return null;
  return new Date(date).toISOString();
}

/**
 * One status change, with the dates it replaces so it can be undone.
 * `effectiveAt` is when it happened for the user (e.g. the applied date).
 */
export function buildStatusChangeEntry(
  previous: Pick<JobApplication, 'status' | 'applied_at' | 'follow_up_date'>,
  nextStatus: ApplicationStatus,
  changedByUserId: string | undefined,
  effectiveAt: Date,
  now: Date = new Date(),
): IJobApplicationStatusHistoryEntry {
  return {
    id: randomUUID(),
    from: previous.status ?? null,
    to: nextStatus,
    changed_at: now.toISOString(),
    effective_at: effectiveAt.toISOString(),
    changed_by_user_id: changedByUserId,
    undo: {
      applied_at: toIsoOrNull(previous.applied_at),
      follow_up_date: toIsoOrNull(previous.follow_up_date),
    },
  };
}

/**
 * When a change to `nextStatus` happened for the user: the applied date for
 * a move to applied, else now.
 */
export function resolveStatusEffectiveAt(
  nextStatus: ApplicationStatus,
  appliedAt: Date | null | undefined,
  now: Date,
): Date {
  return nextStatus === ApplicationStatus.APPLIED && appliedAt
    ? new Date(appliedAt)
    : now;
}

/**
 * Appends a status change and drops the undo snapshot from every earlier
 * entry: only the latest change (the one the toast was for) can be undone,
 * and once it is, nothing older can be.
 */
export function appendUndoableStatusChange(
  history: IJobApplicationStatusHistoryEntry[] | null | undefined,
  entry: IJobApplicationStatusHistoryEntry,
): IJobApplicationStatusHistoryEntry[] {
  const earlier = (history ?? []).map((previous) => {
    if (!previous.undo) return previous;
    const { undo: _dropped, ...withoutUndo } = previous;
    return withoutUndo;
  });
  return [...earlier, entry];
}

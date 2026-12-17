import { StatusUndoRefusal } from '../enums/status-undo-refusal.enum';
import { STATUS_UNDO_WINDOW_MS } from '../constants/application-tracker.constants';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';
import type { StatusUndoDecision } from '../interfaces/job-application-status-change.interface';

/**
 * The status change an undo removes: the latest entry that changed the
 * status (notes such as "tailored" keep the status and are skipped). It must
 * carry an undo snapshot (only the latest change keeps one), be made by the same user, and be at most
 * `STATUS_UNDO_WINDOW_MS` old.
 */
export function resolveStatusUndo(
  history: IJobApplicationStatusHistoryEntry[] | null | undefined,
  userId: string,
  now: Date,
): StatusUndoDecision {
  const entries = history ?? [];
  let entryIndex = entries.length - 1;
  while (
    entryIndex >= 0 &&
    entries[entryIndex].from === entries[entryIndex].to
  ) {
    entryIndex -= 1;
  }
  const entry = entries[entryIndex];
  if (
    !entry ||
    entry.from === null ||
    !entry.undo ||
    entry.changed_by_user_id !== userId
  ) {
    return { canUndo: false, refusal: StatusUndoRefusal.NOTHING_TO_UNDO };
  }
  const ageMs = now.getTime() - new Date(entry.changed_at).getTime();
  if (ageMs > STATUS_UNDO_WINDOW_MS) {
    return { canUndo: false, refusal: StatusUndoRefusal.WINDOW_PASSED };
  }
  return { canUndo: true, entryIndex, entry };
}

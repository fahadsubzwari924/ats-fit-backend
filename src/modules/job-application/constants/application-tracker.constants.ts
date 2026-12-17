/** How long after a status change the same user may undo it (T1). */
export const STATUS_UNDO_WINDOW_MS = 60 * 1000;

export const NOTHING_TO_UNDO_MESSAGE = 'There is no status change to undo.';
export const UNDO_WINDOW_PASSED_MESSAGE =
  'This status change can no longer be undone.';

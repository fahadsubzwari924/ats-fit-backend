/** How long after a status change the same user may undo it (T1). */
export const STATUS_UNDO_WINDOW_MS = 60 * 1000;

export const NOTHING_TO_UNDO_MESSAGE = 'There is no status change to undo.';
export const UNDO_WINDOW_PASSED_MESSAGE =
  'This status change can no longer be undone.';

/** Note body length (T4); the table has the same CHECK. */
export const NOTE_BODY_MIN_LENGTH = 1;
export const NOTE_BODY_MAX_LENGTH = 5000;
export const NOTE_NOT_FOUND_MESSAGE = 'Note not found';

/** Default interview reminder: the day before, at this hour (UTC). */
export const INTERVIEW_REMINDER_HOUR_UTC = 9;
export const INTERVIEW_REMINDER_DAYS_BEFORE = 1;

/** "Add an update" (T5, Q14); the table has the same limits. */
export const EVENT_TITLE_MAX_LENGTH = 200;
export const EVENT_NOTE_MAX_LENGTH = 5000;
export const EVENT_NOT_FOUND_MESSAGE = 'Update not found';

/** Characters of a note shown as a timeline event's detail. */
export const TIMELINE_NOTE_PREVIEW_LENGTH = 280;

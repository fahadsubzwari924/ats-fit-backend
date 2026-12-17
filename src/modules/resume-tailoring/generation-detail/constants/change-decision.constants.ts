/** Accept / revert / edit per change (J6). */
export const CHANGE_DECISION = {
  EDIT_MAX_LENGTH: 600,
  /**
   * Decisions that need a new PDF, per user per hour. Its own budget, not
   * J9's 20 template changes: reviewing one resume can take 20+ clicks.
   */
  MAX_RENDERS_PER_HOUR: 120,
  THROTTLE_KEY_PREFIX: 'generation-decision-render',
  /** Change ids whose line is a whole entry: keep or restore only. */
  KEEP_OR_RESTORE_ONLY_PREFIXES: ['edu-r', 'cert-r'],
  SKILL_SEPARATOR: /\s*,\s*/,
} as const;

export const CHANGE_DECISION_MESSAGES = {
  versionConflict:
    'This resume was changed in another tab. Reload to see the latest version.',
  changeNotFound: 'That change is not on this resume.',
  editTextRequired: 'Write the new text to save an edit.',
  editNotAllowed: 'This line can only be kept or restored, not edited.',
  renderFailed:
    'We could not build the new PDF, so nothing was saved. Try again.',
  storeFailed:
    'We could not save the new PDF, so nothing was saved. Try again.',
  tooManyRenders: `You can change lines ${CHANGE_DECISION.MAX_RENDERS_PER_HOUR} times an hour. Try again later.`,
  noContent: 'This resume has no content to change.',
} as const;

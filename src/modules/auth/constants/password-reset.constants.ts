/** Limits and lifetimes for password reset links. */
export const PASSWORD_RESET = {
  TOKEN_EXPIRY_MS: 60 * 60 * 1000,
  /** Reset emails per user per window (older links count, but stop working). */
  USER_WINDOW_MS: 15 * 60 * 1000,
  USER_MAX_REQUESTS: 3,
  /** Reset emails sent on requests from one IP address per window. */
  IP_WINDOW_MS: 60 * 60 * 1000,
  IP_MAX_REQUESTS: 10,
  /**
   * Token rows are kept this long after they expire (so the limits above can
   * count them), then deleted by the daily purge. Must exceed both windows.
   */
  PURGE_AFTER_EXPIRY_MS: 24 * 60 * 60 * 1000,
} as const;

/** Scheduler name of the daily job that deletes old reset tokens. */
export const PASSWORD_RESET_TOKEN_PURGE_JOB_NAME =
  'purge-old-password-reset-tokens';

/** The email a Google-only account gets when it asks for a reset link. */
export const GOOGLE_SIGN_IN_REMINDER = {
  SUBJECT: 'Sign in to Tairly with Google',
  HEADING: 'Sign in with Google',
  SIGN_IN_PATH: '/signin',
} as const;

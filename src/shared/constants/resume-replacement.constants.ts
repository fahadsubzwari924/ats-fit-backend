// src/shared/constants/resume-replacement.constants.ts
export const RESUME_REPLACEMENT = {
  PREMIUM_MONTHLY_LIMIT: 3,
  /** Free plan: replacements per UTC calendar month. */
  FREE_MONTHLY_LIMIT: 1,
  IDEMPOTENCY_REPLAY_WINDOW_SECONDS: 30,
  ARCHIVE_RETENTION_DAYS: 90,
  RESTORE_WINDOW_DAYS: 7,
  STUCK_JOB_THRESHOLD_MINUTES: 5,
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIME_TYPES: ['application/pdf'] as const,
  IDEMPOTENCY_HEADER: 'Idempotency-Key',
  /** "Use a different file" during onboarding; the first upload is free. */
  ONBOARDING_CHANGE_LIMIT: 3,
  /** Retries of a failed read, per user per UTC day. */
  READING_RETRY_DAILY_LIMIT: 5,
} as const;

/** Scheduler name of the daily job that deletes archives past retention. */
export const ARCHIVE_PURGE_JOB_NAME = 'purge-old-resume-archives';

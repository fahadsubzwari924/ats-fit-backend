/** Event names on the per-user runs stream `GET /resume-tailoring/runs/events`. */
export const TAILORING_RUN_SSE_EVENTS = {
  /** First event: the tray list (same as `GET /resume-tailoring/runs`). */
  SNAPSHOT: 'snapshot',
  RUN_CREATED: 'run_created',
  JOB_PROGRESS: 'job_progress',
  JOB_COMPLETED: 'job_completed',
  JOB_FAILED: 'job_failed',
  JOB_CANCELLED: 'job_cancelled',
  /** A failed job was sent to the queue again (manual retry). */
  JOB_QUEUED: 'job_queued',
  RUN_COMPLETED: 'run_completed',
  HEARTBEAT: 'heartbeat',
} as const;

export type TailoringRunEventName =
  (typeof TAILORING_RUN_SSE_EVENTS)[keyof typeof TAILORING_RUN_SSE_EVENTS];

/** Most jobs in one run; more than one needs Pro (owner decision, Q8). */
export const TAILORING_RUN_MAX_JOBS = 3;
export const TAILORING_RUN_FREE_MAX_JOBS = 1;

/** Tray window: `since` accepts `<n>m`, `<n>h` or `<n>d`, up to 7 days. */
export const TAILORING_RUN_TRAY_DEFAULT_SINCE = '24h';
export const TAILORING_RUN_TRAY_MAX_SINCE_MS = 7 * 24 * 60 * 60 * 1000;
export const TAILORING_RUN_TRAY_SINCE_PATTERN = /^([1-9]\d{0,3})([mhd])$/;
/** Most runs, and most resume reads, the tray lists. */
export const TAILORING_RUN_TRAY_MAX_ITEMS = 20;

/**
 * A job in a step for longer than this is stuck: its worker died or hung.
 * Bull stops a single job after 4 minutes, so 10 leaves a wide margin.
 */
export const STUCK_RUNNING_JOB_AFTER_MINUTES = 10;
/** A job still queued after this lost its queue entry (e.g. Redis reset). */
export const STUCK_QUEUED_JOB_AFTER_MINUTES = 60;
/** How often the sweep looks for stuck jobs (it also runs on boot). */
export const STUCK_JOB_SWEEP_INTERVAL_MS = 2 * 60 * 1000;
export const STUCK_JOB_SWEEP_NAME = 'tailoring_run_stuck_job_sweep';

/** Shown on a job the sweep stopped. No credit is used by a failed job. */
export const STUCK_JOB_USER_MESSAGE =
  'This resume stopped before it finished, so no credit was used. Try again.';

/** Queue message job type of a resume read (O3), listed in the tray. */
export const RESUME_READ_JOB_TYPE = 'extract_resume_content';

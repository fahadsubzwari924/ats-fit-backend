import type { BatchJobState } from '../../../database/entities/batch-tailoring-job.entity';
import type { BatchRunStatus } from '../../../database/entities/batch-tailoring-run.entity';

export const JOB_LIST_DEFAULT_LIMIT = 50;
export const JOB_LIST_MAX_LIMIT = 100;
export const JOB_LIST_SEARCH_MAX_LENGTH = 200;

/** Characters of the latest note shown in the list (`latestNote.body`). */
export const LATEST_NOTE_PREVIEW_LENGTH = 280;

/** "Interview soon" window for Needs you: rolling 7 days from now. */
export const NEEDS_YOU_INTERVIEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A run older than this no longer counts as in progress, so a stuck run
 * can't pin a job to "view progress" (owner decision, 17 Dec 2026).
 */
export const ACTIVE_RUN_MAX_AGE_MINUTES = 30;

/** Batch v2 runs and jobs that are still working (a tailoring run in progress). */
export const ACTIVE_BATCH_RUN_STATUSES: readonly BatchRunStatus[] = [
  'queued',
  'processing',
];
export const ACTIVE_BATCH_JOB_STATES: readonly BatchJobState[] = [
  'queued',
  'analyzing',
  'optimizing',
  'finalizing',
];

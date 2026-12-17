import type { BatchJobState } from '../../../../database/entities/batch-tailoring-job.entity';

/** A job in one of these states is done and never changes again by itself. */
export const TERMINAL_JOB_STATES: readonly BatchJobState[] = [
  'completed',
  'failed',
  'cancelled',
];

/** A job in one of these states is being worked on by a worker. */
export const RUNNING_JOB_STATES: readonly BatchJobState[] = [
  'analyzing',
  'optimizing',
  'finalizing',
];

/**
 * $1 run id. Moves a run whose jobs are all done to its final status; a run
 * left with no jobs (all cancelled) is `cancelled`. Only the caller that
 * flips it gets a row back. `completed_at` and `created_at` both come from
 * the database clock, so their difference is the run's total time.
 */
export const FINISH_RUN_SQL = `
  UPDATE batch_tailoring_runs
     SET status = CASE
           WHEN total_jobs = 0 THEN 'cancelled'
           WHEN failed_jobs = 0 THEN 'completed'
           WHEN completed_jobs = 0 THEN 'failed'
           ELSE 'partial'
         END,
         completed_at = LOCALTIMESTAMP
   WHERE id = $1
     AND status NOT IN ('completed', 'partial', 'failed', 'cancelled')
     AND completed_jobs + failed_jobs >= total_jobs
  RETURNING total_jobs, completed_jobs, failed_jobs, status, user_id,
            completed_at,
            EXTRACT(EPOCH FROM (completed_at - created_at)) * 1000 AS duration_ms`;

/**
 * $1 run id. Moves the run's batch-run credit from one state to another;
 * only the caller that makes the move gets a row back (idempotent).
 * $2 from, $3 to.
 */
export const MOVE_BATCH_CREDIT_SQL = `
  UPDATE batch_tailoring_runs SET batch_credit = $3
  WHERE id = $1 AND batch_credit = $2
  RETURNING user_id`;

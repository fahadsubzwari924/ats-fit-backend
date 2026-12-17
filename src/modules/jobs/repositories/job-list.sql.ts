import { InterviewOutcome } from '../../job-application/enums/interview-outcome.enum';
import type { JobListScope } from '../interfaces/job-list-filters.interface';

/**
 * Extra `job_applications ja` conditions for a scope. Appends its values to
 * `params` and refers to them by position.
 */
export function scopeCondition(scope: JobListScope, params: unknown[]): string {
  const conditions: string[] = [];
  if (!scope.includeArchived) conditions.push('ja.archived_at IS NULL');
  if (scope.jobId) {
    params.push(scope.jobId);
    conditions.push(`ja.id = $${params.length}`);
  }
  return conditions.map((condition) => ` AND ${condition}`).join('');
}

/*
 * Interview times are `timestamp` (no zone) holding the app's wall-clock
 * time, so "now" ($2) is cast to `timestamp` the same way (the offset is
 * dropped) to compare like with like.
 */
const IS_UPCOMING = `(i.scheduled_at > $2::timestamp AND i.outcome = '${InterviewOutcome.PENDING}')`;
const HAPPENED_AT = 'COALESCE(i.completed_at, i.scheduled_at)';

/** $1 user id, $2 now. Rank 1 per (job, upcoming?) = next upcoming / last past. */
export const INTERVIEW_SUMMARIES_SQL = (scopeSql: string): string => `
  SELECT ranked.* FROM (
    SELECT i.id,
           i.job_application_id AS "jobApplicationId",
           i.stage,
           i.outcome,
           i.scheduled_at AS "scheduledAt",
           ${HAPPENED_AT} AS "happenedAt",
           i.interviewer_name AS "interviewerName",
           i.reminder_at AS "reminderAt",
           ${IS_UPCOMING} AS "isUpcoming",
           ROW_NUMBER() OVER (
             PARTITION BY i.job_application_id, ${IS_UPCOMING}
             ORDER BY CASE WHEN ${IS_UPCOMING} THEN i.scheduled_at END ASC,
                      ${HAPPENED_AT} DESC
           ) AS rank
      FROM job_application_interviews i
      JOIN job_applications ja ON ja.id = i.job_application_id
     WHERE ja.user_id = $1${scopeSql}
       AND i.outcome <> '${InterviewOutcome.CANCELLED}'
       AND (${IS_UPCOMING} OR ${HAPPENED_AT} <= $2::timestamp)
  ) ranked
  WHERE ranked.rank = 1`;

/**
 * $1 user id, $2 active run statuses, $3 active job states, $4 max age in
 * minutes. `created_at` is a zone-less column defaulting to the database's
 * now, so it is compared with LOCALTIMESTAMP.
 */
export const ACTIVE_RUNS_SQL = (scopeSql: string): string => `
  SELECT DISTINCT ON (bj.job_application_id)
         bj.job_application_id AS "jobApplicationId",
         bj.id AS "batchJobId",
         bj.batch_id AS "runId",
         bj.state,
         bj.stage
    FROM batch_tailoring_jobs bj
    JOIN batch_tailoring_runs br ON br.id = bj.batch_id
    JOIN job_applications ja ON ja.id = bj.job_application_id
   WHERE br.user_id = $1
     AND ja.user_id = $1${scopeSql}
     AND br.status = ANY($2)
     AND bj.state = ANY($3)
     AND bj.created_at > LOCALTIMESTAMP - make_interval(mins => $4)
   ORDER BY bj.job_application_id, bj.created_at DESC`;

/**
 * $1 user id, $2 preview length. Newest note per job (cut to the preview
 * length) with the job's note count, in one pass.
 */
export const NOTE_SUMMARIES_SQL = (scopeSql: string): string => `
  SELECT DISTINCT ON (n.job_application_id)
         n.job_application_id AS "jobApplicationId",
         n.id,
         LEFT(n.body, $2) AS body,
         char_length(n.body) > $2 AS "isTruncated",
         n.created_at AS "createdAt",
         COUNT(*) OVER (PARTITION BY n.job_application_id)::int AS "notesCount"
    FROM job_application_notes n
    JOIN job_applications ja ON ja.id = n.job_application_id
   WHERE ja.user_id = $1${scopeSql}
   ORDER BY n.job_application_id, n.created_at DESC, n.id DESC`;

/**
 * $1 user id, $2 now. Per job, the upcoming pending interview whose
 * reminder is due, earliest reminder first (any interview, not only the
 * next one).
 */
export const DUE_INTERVIEW_REMINDERS_SQL = (scopeSql: string): string => `
  SELECT DISTINCT ON (i.job_application_id)
         i.job_application_id AS "jobApplicationId",
         i.id AS "interviewId",
         i.scheduled_at AS "scheduledAt",
         i.reminder_at AS "reminderAt"
    FROM job_application_interviews i
    JOIN job_applications ja ON ja.id = i.job_application_id
   WHERE ja.user_id = $1${scopeSql}
     AND ${IS_UPCOMING}
     AND i.reminder_at <= $2
   ORDER BY i.job_application_id, i.reminder_at ASC, i.scheduled_at ASC`;

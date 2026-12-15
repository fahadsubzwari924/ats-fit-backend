import { Job } from 'bull';

/**
 * True when the attempt currently running is the job's last one, i.e. a
 * failure now will not be retried by Bull. `attemptsMade` counts attempts
 * that already finished, so the running attempt is `attemptsMade + 1`.
 */
export function isFinalBullAttempt(
  job: Pick<Job, 'attemptsMade' | 'opts'>,
): boolean {
  const maxAttempts = job.opts?.attempts ?? 1;
  return job.attemptsMade + 1 >= maxAttempts;
}

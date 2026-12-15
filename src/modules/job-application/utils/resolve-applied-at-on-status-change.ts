import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { IUpdateJobApplication } from '../interfaces/job-application.interface';

/**
 * Default `applied_at` to "now" when a job moves into `applied` and neither
 * the request nor the stored row has a date. A client-sent `applied_at` is
 * applied by the caller, and an existing date is never overwritten, so this
 * returns `undefined` in those cases.
 */
export function resolveAppliedAtOnStatusChange(
  previous: JobApplication,
  update: IUpdateJobApplication,
): Date | undefined {
  const isMovingToApplied =
    update.status === ApplicationStatus.APPLIED &&
    previous.status !== ApplicationStatus.APPLIED;

  if (!isMovingToApplied || update.applied_at || previous.applied_at) {
    return undefined;
  }
  return new Date();
}

import {
  ApplicationSource,
  ApplicationStatus,
} from '../../../database/entities/job-application.entity';
import { ICreateJobApplication } from '../interfaces/job-application.interface';

/**
 * Client may send `applied_at` (ISO). Without a valid date, a tailored_resume
 * row created directly as `applied` defaults to "now". Any other status
 * (e.g. `wishlist` for auto-tracked tailorings) keeps `applied_at` empty until
 * the user marks the job as applied.
 */
export function resolveAppliedAtOnCreate(
  data: ICreateJobApplication,
  initialStatus: ApplicationStatus,
): Date | undefined {
  if (data.applied_at?.trim()) {
    const parsed = new Date(data.applied_at);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  if (
    initialStatus === ApplicationStatus.APPLIED &&
    data.application_source === ApplicationSource.TAILORED_RESUME
  ) {
    return new Date();
  }
  return undefined;
}

import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

export const JOB_DESCRIPTION_LOCKED_MESSAGE =
  'The job description cannot be changed once it is saved. The fit check and tailored resumes are built on it.';

function normalizeDescription(description: string | null | undefined): string {
  return (description ?? '').trim();
}

/**
 * A job's description is locked once it has one. A tracked-only job with no
 * description may get one once. Sending the saved description again is fine.
 * `incoming === undefined` means the update does not touch the field.
 */
export function assertJobDescriptionEditable(
  saved: string | null | undefined,
  incoming: string | null | undefined,
): void {
  if (incoming === undefined) return;
  const savedDescription = normalizeDescription(saved);
  if (!savedDescription) return;
  if (normalizeDescription(incoming) === savedDescription) return;
  throw new BadRequestException(
    JOB_DESCRIPTION_LOCKED_MESSAGE,
    ERROR_CODES.JOB_DESCRIPTION_LOCKED,
  );
}

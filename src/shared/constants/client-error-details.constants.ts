import { ERROR_CODES } from './error-codes';
import { ResumeReplacementErrorCode } from '../enums/resume-replacement.enum';

/**
 * Error codes whose `details` are sent to the client. Opt-in on purpose:
 * many internal throw sites (email, S3, AI) put config, recipients or raw
 * errors in `details`, which must never leave the server. Add a code here
 * only when its details hold the user's own limits or dates.
 */
export const ERROR_CODES_WITH_CLIENT_DETAILS: ReadonlySet<string> = new Set([
  ERROR_CODES.RATE_LIMIT_EXCEEDED,
  // The user's own letter: current version, text and edit time (L1 409).
  ERROR_CODES.COVER_LETTER_VERSION_CONFLICT,
  // The version of the user's own decisions (J6 409): `{ currentVersion }`.
  ERROR_CODES.DECISIONS_VERSION_CONFLICT,
  // When the user's own paid Pro ends (S4 409): `{ endsOn }`.
  ERROR_CODES.PRO_STILL_ACTIVE,
  ResumeReplacementErrorCode.REPLACEMENT_QUOTA_EXCEEDED,
  ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
  ResumeReplacementErrorCode.RESUME_READING_RETRY_LIMIT_REACHED,
  // O6: `{ questionIds }`, the ids from the request that are not the user's.
  ERROR_CODES.PROFILE_QUESTION_NOT_FOUND,
  // O7 regenerate: `{ questionsStatus }` (409), `{ limit, remaining, resetsAt }` (429, 502).
  ERROR_CODES.PROFILE_QUESTIONS_NOT_FAILED,
  ERROR_CODES.PROFILE_QUESTIONS_REGENERATE_LIMIT_REACHED,
  ERROR_CODES.QUESTION_GENERATION_FAILED,
]);

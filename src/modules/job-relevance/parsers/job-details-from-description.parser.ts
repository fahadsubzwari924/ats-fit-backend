import { JOB_RELEVANCE_CONSTANTS } from '../constants/job-relevance.constants';
import type { JobDetailsFromDescription } from '../interfaces/job-details-from-description.interface';

/**
 * Words a model sometimes writes instead of leaving a field empty. Matched
 * against the whole value (case-insensitive), never as a substring.
 */
const NOT_STATED_PLACEHOLDERS = new Set([
  'unknown',
  'not specified',
  'not stated',
  'not mentioned',
  'not provided',
  'unspecified',
  'n/a',
  'na',
  'none',
  'null',
  '-',
]);

/**
 * Cleans one value from the model: non-strings, blanks and "unknown"-style
 * placeholders become an empty string; whitespace is collapsed and the
 * value is capped at `JOB_DETAILS.MAX_LENGTH` characters.
 */
export function cleanJobDetail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (NOT_STATED_PLACEHOLDERS.has(collapsed.toLowerCase())) return '';
  return collapsed
    .slice(0, JOB_RELEVANCE_CONSTANTS.JOB_DETAILS.MAX_LENGTH)
    .trim();
}

/**
 * Reads `jobPosition` / `companyName` from the relevance tool input. A
 * missing or malformed field is treated as "not stated" (empty string) so
 * it never fails the fit check itself.
 */
export function parseJobDetailsFromDescription(
  toolInput: Record<string, unknown>,
): JobDetailsFromDescription {
  return {
    jobPosition: cleanJobDetail(toolInput.jobPosition),
    companyName: cleanJobDetail(toolInput.companyName),
  };
}

/**
 * Outcome of profile question generation for one read (O7). Lets the UI tell
 * "nothing to improve" from "question generation failed" (which can be
 * retried with POST /resume-tailoring/profile-questions/regenerate).
 */
export enum ProfileQuestionsStatus {
  OK = 'ok',
  FAILED = 'failed',
  NONE_NEEDED = 'none_needed',
}

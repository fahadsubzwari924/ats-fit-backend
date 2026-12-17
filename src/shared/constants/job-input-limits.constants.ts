/**
 * One set of input limits for a job's text (J8). Every DTO that accepts a
 * job description, position or company name reads these, so a job that can
 * be saved can always be fit-checked and tailored.
 */
export const JOB_INPUT_LIMITS = {
  DESCRIPTION_MIN_LENGTH: 20,
  DESCRIPTION_MAX_LENGTH: 20_000,
  POSITION_MIN_LENGTH: 2,
  POSITION_MAX_LENGTH: 100,
  COMPANY_NAME_MIN_LENGTH: 2,
  COMPANY_NAME_MAX_LENGTH: 100,
} as const;

/** Human form of the description limits, for validation messages. */
export const JOB_DESCRIPTION_LIMIT_MESSAGES = {
  TOO_SHORT: `Job description must be at least ${JOB_INPUT_LIMITS.DESCRIPTION_MIN_LENGTH} characters long`,
  TOO_LONG: `Job description cannot exceed ${JOB_INPUT_LIMITS.DESCRIPTION_MAX_LENGTH.toLocaleString('en-US')} characters`,
} as const;

/** Why a job was saved without a fit result. */
export enum FitUnavailableReason {
  /** The user's monthly fit-check limit is used up. */
  LIMIT_REACHED = 'limit_reached',
  /** The fit check errored or the feature is turned off. */
  FAILED = 'failed',
  /** The user has no resume (or an empty one) to check against. */
  NO_RESUME = 'no_resume',
}

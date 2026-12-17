/**
 * Where a user's current plan comes from. A paid subscription always wins
 * over beta access; a user with neither is on the free plan.
 */
export enum PlanSource {
  SUBSCRIPTION = 'subscription',
  BETA = 'beta',
  FREE = 'free',
}

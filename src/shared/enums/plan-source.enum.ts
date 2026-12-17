/**
 * Where a user's current plan comes from. Precedence: paid subscription >
 * active beta > granted (`users.plan = premium` for another reason, e.g. a
 * manual grant) > free.
 */
export enum PlanSource {
  SUBSCRIPTION = 'subscription',
  BETA = 'beta',
  GRANTED = 'granted',
  FREE = 'free',
}

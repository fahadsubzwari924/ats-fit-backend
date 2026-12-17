import { UserPlan } from '../../database/entities/user.entity';
import { PlanSource } from '../enums/plan-source.enum';
import {
  PlanSourceResolution,
  PlanSourceUserFields,
  SubscriptionHistory,
} from '../interfaces/plan-source.interface';

/**
 * Decides where the user's plan comes from (owner decision, 17 Dec 2026):
 * a paid subscription wins over beta; active beta gives Pro until
 * `beta_access_until`; `users.plan = premium` for a user who never had a
 * subscription row is a manual grant (`granted`). A premium user with only
 * past rows is free: their downgrade just hasn't run yet. After beta ends the user is a
 * normal free user and `betaEndedOn` lets the Plan tab say "Your beta ended
 * on <date>".
 */
export function resolvePlanSource(
  user: PlanSourceUserFields,
  history: SubscriptionHistory,
  now: Date = new Date(),
): PlanSourceResolution {
  if (history.hasPaidSubscription) {
    return {
      planSource: PlanSource.SUBSCRIPTION,
      betaEndsOn: null,
      betaEndedOn: null,
    };
  }

  const betaUntil = user.is_beta_user ? user.beta_access_until : null;
  if (betaUntil && betaUntil > now) {
    return {
      planSource: PlanSource.BETA,
      betaEndsOn: betaUntil,
      betaEndedOn: null,
    };
  }

  if (user.plan === UserPlan.PREMIUM && !history.hasAnySubscription) {
    return {
      planSource: PlanSource.GRANTED,
      betaEndsOn: null,
      betaEndedOn: null,
    };
  }

  return {
    planSource: PlanSource.FREE,
    betaEndsOn: null,
    betaEndedOn: betaUntil ?? null,
  };
}

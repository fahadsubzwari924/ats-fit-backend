import { UserPlan } from '../../database/entities/user.entity';
import { PlanSource } from '../enums/plan-source.enum';
import {
  PlanSourceUserFields,
  PlanSourceResolution,
} from '../interfaces/plan-source.interface';

/**
 * Decides where the user's plan comes from (owner decision, 17 Dec 2026):
 * a paid subscription wins over beta; active beta gives Pro until
 * `beta_access_until`; `users.plan = premium` without either is `granted`
 * (the same rule that makes `isPremium` true); after beta ends the user is a
 * normal free user and `betaEndedOn` lets the Plan tab say "Your beta ended
 * on <date>".
 */
export function resolvePlanSource(
  user: PlanSourceUserFields,
  hasPaidSubscription: boolean,
  now: Date = new Date(),
): PlanSourceResolution {
  if (hasPaidSubscription) {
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

  if (user.plan === UserPlan.PREMIUM) {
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

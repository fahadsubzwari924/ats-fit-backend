import { PlanSource } from '../enums/plan-source.enum';
import {
  BetaAccessFields,
  PlanSourceResolution,
} from '../interfaces/plan-source.interface';

/**
 * Decides where the user's plan comes from (owner decision, 17 Dec 2026):
 * a paid subscription wins over beta; active beta gives Pro until
 * `beta_access_until`; after beta ends the user is a normal free user and
 * `betaEndedOn` lets the Plan tab say "Your beta ended on <date>".
 */
export function resolvePlanSource(
  user: BetaAccessFields,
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

  return {
    planSource: PlanSource.FREE,
    betaEndsOn: null,
    betaEndedOn: betaUntil ?? null,
  };
}

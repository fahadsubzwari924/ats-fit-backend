import { User } from '../../database/entities/user.entity';
import { PlanSource } from '../enums/plan-source.enum';

export type PlanSourceUserFields = Pick<
  User,
  'plan' | 'is_beta_user' | 'beta_access_until'
>;

export interface PlanSourceResolution {
  planSource: PlanSource;
  /** Set only while beta access is what gives the user Pro. */
  betaEndsOn: Date | null;
  /** Set only for a free user whose beta access has already ended. */
  betaEndedOn: Date | null;
}

/** What the user's `user_subscriptions` rows say about their plan. */
export interface SubscriptionHistory {
  /** A row still gives paid access (see `hasPaidAccess`). */
  hasPaidSubscription: boolean;
  /** The user has any row at all, past or present. */
  hasAnySubscription: boolean;
}

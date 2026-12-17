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

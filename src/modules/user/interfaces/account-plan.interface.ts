import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { SignInMethod } from '../enums/sign-in-method.enum';

/** One metered feature's credits this month. `limit: null` = unlimited. */
export interface FeatureCredit {
  feature: string;
  label: string;
  used: number;
  limit: number | null;
  remaining: number | null;
}

/** Account and plan fields added to `GET /users/me`. */
export interface AccountPlanSummary {
  signInMethod: SignInMethod;
  planSource: PlanSource;
  betaEndsOn: Date | null;
  creditsResetOn: Date;
  credits: FeatureCredit[];
}

import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { PlanSourceResolution } from '../../../shared/interfaces/plan-source.interface';
import { BillingCycle } from '../enums/billing-cycle.enum';
import {
  ChargeOutcome,
  SubscriptionOverviewStatus,
} from '../enums/subscription-overview.enum';

export interface LastPayment {
  date: Date;
  amount: number;
  status: ChargeOutcome;
}

export interface PaymentFailedNotice {
  amount: number;
  date: Date;
}

export interface CheckoutEligibility {
  canStartCheckout: boolean;
  /** When a Pro that is still paid ends and a new checkout becomes possible. */
  canStartAgainOn: Date | null;
}

/**
 * `GET /subscriptions/me`. Never carries gateway subscription, customer,
 * checkout or transaction ids.
 */
export interface SubscriptionOverview extends CheckoutEligibility {
  status: SubscriptionOverviewStatus;
  billingCycle: BillingCycle | null;
  amount: number | null;
  currency: string | null;
  /** When this subscription row was created by the activation webhook. */
  startedAt: Date | null;
  currentPeriodEnd: Date | null;
  renewsOn: Date | null;
  endsOn: Date | null;
  nextChargeAmount: number | null;
  lastPayment: LastPayment | null;
  paymentFailed: PaymentFailedNotice | null;
  planSource: PlanSource;
  betaEndsOn: Date | null;
  betaEndedOn: Date | null;
}

/** A charge-like payment_history row, already reduced to safe fields. */
export interface ChargeRecord {
  date: Date;
  amount: number;
  outcome: ChargeOutcome;
}

/** Everything the overview mapper needs, already loaded. */
export interface SubscriptionOverviewInput {
  subscription: UserSubscription | null;
  eligibility: CheckoutEligibility;
  planSource: PlanSourceResolution;
  lastCharge: ChargeRecord | null;
  lastFailedCharge: ChargeRecord | null;
  now: Date;
}

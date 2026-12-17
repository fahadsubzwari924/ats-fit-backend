import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import {
  hasPaidAccess,
  isOverdueCancellation,
} from '../../../shared/utils/subscription-access.util';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { SubscriptionOverviewStatus } from '../enums/subscription-overview.enum';
import { CheckoutRefusalReason } from '../enums/checkout-refusal.enum';
import { resolveCheckoutRefusal } from './checkout-eligibility.util';
import {
  CheckoutEligibility,
  SubscriptionOverview,
  SubscriptionOverviewInput,
} from '../interfaces/subscription-overview.interface';

/**
 * The subscription the Plan tab is about: the newest one that still gives
 * paid access, otherwise the newest one. `subscriptions` must be newest first.
 */
export function pickCurrentSubscription(
  subscriptions: UserSubscription[],
  now: Date,
): UserSubscription | null {
  return (
    subscriptions.find((subscription) => hasPaidAccess(subscription, now)) ??
    subscriptions[0] ??
    null
  );
}

export function toOverviewStatus(
  subscription: UserSubscription | null,
  now: Date,
): SubscriptionOverviewStatus {
  // The paid period is over even if the `expired` webhook hasn't landed.
  if (subscription && isOverdueCancellation(subscription, now)) {
    return SubscriptionOverviewStatus.EXPIRED;
  }
  switch (subscription?.status) {
    case undefined:
      return SubscriptionOverviewStatus.NONE;
    case SubscriptionStatus.ACTIVE:
      return SubscriptionOverviewStatus.ACTIVE;
    case SubscriptionStatus.SCHEDULED_CANCEL:
      return SubscriptionOverviewStatus.SCHEDULED_CANCEL;
    case SubscriptionStatus.PAST_DUE:
      return SubscriptionOverviewStatus.PAST_DUE;
    default:
      // cancelled, expired, paused: no paid access any more.
      return SubscriptionOverviewStatus.EXPIRED;
  }
}

/** Same rule as the checkout endpoint (`resolveCheckoutRefusal`). */
export function resolveCheckoutEligibility(
  subscriptions: UserSubscription[],
  now: Date,
): CheckoutEligibility {
  const refusal = resolveCheckoutRefusal(subscriptions, now);
  return {
    canStartCheckout: refusal === null,
    canStartAgainOn:
      refusal?.reason === CheckoutRefusalReason.PRO_STILL_ACTIVE
        ? refusal.endsOn
        : null,
  };
}

/**
 * When the subscription renews: its period end, only while it is active.
 * Shared by GET /subscriptions/me and GET /users/feature-usage so both
 * always show the same date.
 */
export function resolveRenewsOn(
  subscription: UserSubscription | null,
  now: Date,
): Date | null {
  return toOverviewStatus(subscription, now) ===
    SubscriptionOverviewStatus.ACTIVE
    ? subscription.ends_at
    : null;
}

export function buildSubscriptionOverview(
  input: SubscriptionOverviewInput,
): SubscriptionOverview {
  const { subscription, eligibility, planSource, lastCharge, now } = input;
  const status = toOverviewStatus(subscription, now);
  const amount = subscription ? Number(subscription.amount) : null;

  return {
    status,
    billingCycle: subscription?.subscription_plan?.billing_cycle ?? null,
    amount,
    currency: subscription?.currency ?? null,
    startedAt: subscription?.created_at ?? null,
    currentPeriodEnd: subscription?.ends_at ?? null,
    renewsOn: resolveRenewsOn(subscription, now),
    endsOn: resolveEndsOn(subscription, status),
    nextChargeAmount:
      status === SubscriptionOverviewStatus.ACTIVE ||
      status === SubscriptionOverviewStatus.PAST_DUE
        ? amount
        : null,
    lastPayment: lastCharge
      ? {
          date: lastCharge.date,
          amount: lastCharge.amount,
          status: lastCharge.outcome,
        }
      : null,
    paymentFailed: resolvePaymentFailed(input, status, amount),
    ...eligibility,
    planSource: planSource.planSource,
    betaEndsOn: planSource.betaEndsOn,
    betaEndedOn: planSource.betaEndedOn,
  };
}

function resolveEndsOn(
  subscription: UserSubscription | null,
  status: SubscriptionOverviewStatus,
): Date | null {
  if (status === SubscriptionOverviewStatus.SCHEDULED_CANCEL) {
    return subscription.ends_at;
  }
  if (status !== SubscriptionOverviewStatus.EXPIRED) return null;
  // An immediate cancel ends access when it happens, not at period end.
  if (
    subscription.status === SubscriptionStatus.CANCELLED &&
    subscription.cancelled_at
  ) {
    return subscription.cancelled_at;
  }
  return subscription.ends_at;
}

/**
 * Only a past-due subscription shows the failed-payment alert: the latest
 * failed charge's amount and date, or the subscription's own when no failed
 * row was recorded.
 */
function resolvePaymentFailed(
  input: SubscriptionOverviewInput,
  status: SubscriptionOverviewStatus,
  amount: number | null,
): SubscriptionOverview['paymentFailed'] {
  if (status !== SubscriptionOverviewStatus.PAST_DUE) return null;
  const failed = input.lastFailedCharge;
  return {
    amount: failed?.amount ?? amount,
    date: failed?.date ?? input.subscription.updated_at,
  };
}

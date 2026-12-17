import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import {
  hasPaidAccess,
  isOverdueCancellation,
} from '../../../shared/utils/subscription-access.util';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { SubscriptionOverviewStatus } from '../enums/subscription-overview.enum';
import {
  CheckoutEligibility,
  SubscriptionOverview,
  SubscriptionOverviewInput,
} from '../interfaces/subscription-overview.interface';

/** Statuses after which the user can buy Pro again only once `ends_at` passes. */
const ENDING_STATUSES: readonly SubscriptionStatus[] = [
  SubscriptionStatus.SCHEDULED_CANCEL,
  SubscriptionStatus.PAST_DUE,
];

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

/**
 * Mirrors the checkout endpoint's refusal (`is_active && !is_cancelled`)
 * and also refuses while a cancelling or past-due Pro is still paid for
 * (`ends_at > now`), which is what S4 adds to the endpoint.
 */
export function resolveCheckoutEligibility(
  subscriptions: UserSubscription[],
  now: Date,
): CheckoutEligibility {
  const isRenewing = subscriptions.some(
    (subscription) => subscription.is_active && !subscription.is_cancelled,
  );
  if (isRenewing) {
    return { canStartCheckout: false, canStartAgainOn: null };
  }

  const stillPaidUntil = subscriptions
    .filter(
      (subscription) =>
        ENDING_STATUSES.includes(subscription.status) &&
        subscription.ends_at > now,
    )
    .map((subscription) => subscription.ends_at)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return stillPaidUntil
    ? { canStartCheckout: false, canStartAgainOn: stillPaidUntil }
    : { canStartCheckout: true, canStartAgainOn: null };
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
    renewsOn:
      status === SubscriptionOverviewStatus.ACTIVE
        ? subscription.ends_at
        : null,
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

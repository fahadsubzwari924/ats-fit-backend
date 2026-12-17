import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { hasPaidAccess } from '../../../shared/utils/subscription-access.util';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { CheckoutRefusalReason } from '../enums/checkout-refusal.enum';
import { CheckoutRefusal } from '../interfaces/checkout-refusal.interface';

/** Statuses after which the user can buy Pro again only once Pro ends. */
const ENDING_STATUSES: readonly SubscriptionStatus[] = [
  SubscriptionStatus.SCHEDULED_CANCEL,
  SubscriptionStatus.PAST_DUE,
];

/**
 * The one rule for "may this user start a checkout?", shared by
 * `POST /subscriptions/checkout` and `GET /subscriptions/me`.
 *
 * - A renewing subscription (`is_active && !is_cancelled`, any status but
 *   the ending ones) keeps today's `ACTIVE_SUBSCRIPTION_EXISTS` refusal.
 * - `scheduled_cancel` before `ends_at`, or `past_due` (Pro is kept during
 *   Creem's retries, Q17) → `PRO_STILL_ACTIVE` (S4).
 * - Anything else (expired, cancelled, unpaid, a past `scheduled_cancel`) →
 *   `null`: checkout allowed.
 */
export function resolveCheckoutRefusal(
  subscriptions: UserSubscription[],
  now: Date,
): CheckoutRefusal | null {
  const isRenewing = subscriptions.some(
    (subscription) =>
      !ENDING_STATUSES.includes(subscription.status) &&
      subscription.is_active &&
      !subscription.is_cancelled,
  );
  if (isRenewing) {
    return { reason: CheckoutRefusalReason.ACTIVE_SUBSCRIPTION_EXISTS };
  }

  const stillPaid = subscriptions.filter(
    (subscription) =>
      ENDING_STATUSES.includes(subscription.status) &&
      hasPaidAccess(subscription, now),
  );
  if (stillPaid.length === 0) return null;

  return {
    reason: CheckoutRefusalReason.PRO_STILL_ACTIVE,
    endsOn: resolveProEndDate(stillPaid),
  };
}

/** Latest paid-period end; none while any payment is being retried. */
function resolveProEndDate(stillPaid: UserSubscription[]): Date | null {
  const isRetryingPayment = stillPaid.some(
    (subscription) => subscription.status === SubscriptionStatus.PAST_DUE,
  );
  if (isRetryingPayment) return null;

  return stillPaid
    .map((subscription) => subscription.ends_at)
    .sort((a, b) => b.getTime() - a.getTime())[0];
}

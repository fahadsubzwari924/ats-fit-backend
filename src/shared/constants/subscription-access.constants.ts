import { SubscriptionStatus } from '../../modules/subscription/enums/subscription-status.enum';

/**
 * Subscription statuses that give paid access regardless of `ends_at`:
 * renewing, or in payment retries.
 */
export const OPEN_ENDED_PAID_STATUSES: readonly SubscriptionStatus[] = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
];

/**
 * A cancelling subscription gives paid access only until `ends_at`. Once
 * that passes it counts as expired, even before the `expired` webhook lands.
 */
export const CANCELLING_STATUS = SubscriptionStatus.SCHEDULED_CANCEL;

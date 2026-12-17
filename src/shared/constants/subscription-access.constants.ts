import { SubscriptionStatus } from '../../modules/subscription/enums/subscription-status.enum';

/**
 * Subscription statuses that mean the user is (still) a paying Pro customer:
 * renewing, cancelling at period end, or in payment retries. Any of these
 * makes the plan source `subscription`, even for a beta user.
 */
export const PAID_ACCESS_SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] =
  [
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.SCHEDULED_CANCEL,
    SubscriptionStatus.PAST_DUE,
  ];

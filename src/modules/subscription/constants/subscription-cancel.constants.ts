import { SubscriptionStatus } from '../enums/subscription-status.enum';

/**
 * Gateway states that mean "this subscription will not renew". A failed
 * cancel call against one of these is treated as done (e.g. the first try
 * succeeded at the gateway but the response was lost).
 */
export const GATEWAY_CANCELLED_STATUSES: ReadonlySet<SubscriptionStatus> =
  new Set([SubscriptionStatus.CANCELLED, SubscriptionStatus.SCHEDULED_CANCEL]);

/**
 * Upper bound for one gateway cancel request. The Creem SDK has no timeout
 * by default, so a hung call would hang the user's request.
 */
export const GATEWAY_CANCEL_TIMEOUT_MS = 15_000;

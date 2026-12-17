import { CreemEventType } from '../externals/enums/creem-events.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { ChargeOutcome } from '../enums/subscription-overview.enum';

/**
 * The `payment_history.event_type` values the payments list shows, and how
 * each reads. Everything else (checkout, active, cancel, update, pause,
 * expired, unpaid, dispute) is lifecycle noise or a duplicate of one of these:
 * - `subscription.paid` fires on the first payment and every renewal, so
 *   `checkout.completed` / `subscription.active` would double the first one.
 * - `subscription.past_due` is the failed charge; `unpaid` is Creem giving
 *   up on that same charge, not a second one.
 * - A refund is its own row (Q18); the original charge stays `paid`.
 */
export const PAYMENT_LIST_OUTCOME_BY_EVENT: ReadonlyMap<string, ChargeOutcome> =
  new Map([
    [CreemEventType.SUBSCRIPTION_PAID, ChargeOutcome.PAID],
    [CreemEventType.SUBSCRIPTION_PAST_DUE, ChargeOutcome.FAILED],
    [CreemEventType.REFUND_CREATED, ChargeOutcome.REFUNDED],
  ]);

export const PAYMENT_LIST_EVENT_TYPES: readonly string[] = [
  ...PAYMENT_LIST_OUTCOME_BY_EVENT.keys(),
];

export const FAILED_CHARGE_EVENT_TYPES: readonly string[] = [
  CreemEventType.SUBSCRIPTION_PAST_DUE,
];

/** Tairly sells one paid plan. */
export const PAID_PLAN_LABEL = 'Pro';
export const REFUND_LABEL = 'Refund';

export const BILLING_CYCLE_LABELS: Readonly<Record<BillingCycle, string>> = {
  [BillingCycle.MONTHLY]: 'monthly',
  [BillingCycle.YEARLY]: 'yearly',
};

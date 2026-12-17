import { CheckoutRefusalReason } from '../enums/checkout-refusal.enum';

/** Client-facing details of a `PRO_STILL_ACTIVE` refusal. */
export interface ProStillActiveDetails {
  /**
   * When the paid Pro ends and a new checkout becomes possible. `null` while
   * a payment is being retried: Pro has no fixed end then (it renews if a
   * retry succeeds, and ends when Creem gives up).
   */
  endsOn: Date | null;
}

export type CheckoutRefusal =
  | { reason: CheckoutRefusalReason.ACTIVE_SUBSCRIPTION_EXISTS }
  | ({
      reason: CheckoutRefusalReason.PRO_STILL_ACTIVE;
    } & ProStillActiveDetails);

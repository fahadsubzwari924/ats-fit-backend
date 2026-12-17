/** Why `POST /subscriptions/checkout` refuses to start a new checkout. */
export enum CheckoutRefusalReason {
  /** A renewing Pro (status `active`, not cancelled). */
  ACTIVE_SUBSCRIPTION_EXISTS = 'active_subscription_exists',
  /** Pro is cancelling or in payment retries but still paid for (S4). */
  PRO_STILL_ACTIVE = 'pro_still_active',
}

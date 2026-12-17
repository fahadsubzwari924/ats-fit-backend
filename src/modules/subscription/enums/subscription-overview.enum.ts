/** Subscription state as the settings screens show it. */
export enum SubscriptionOverviewStatus {
  NONE = 'none',
  ACTIVE = 'active',
  SCHEDULED_CANCEL = 'scheduled_cancel',
  PAST_DUE = 'past_due',
  EXPIRED = 'expired',
}

/** Outcome of a charge as the Plan tab shows it. */
export enum ChargeOutcome {
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

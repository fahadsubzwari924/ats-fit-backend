import { SubscriptionStatus } from '../enums/subscription-status.enum';

/** Keys this module writes into `user_subscriptions.metadata`. */
export const SUBSCRIPTION_METADATA_KEYS = {
  /** Envelope time of the newest webhook event applied to the row. */
  LAST_EVENT_AT: 'lastWebhookEventAt',
  /** When the current run of failed renewals started (S2). */
  PAST_DUE_SINCE: 'pastDueSince',
  DISPUTED_AT: 'disputedAt',
  DISPUTED_EVENT_ID: 'disputedEventId',
} as const;

/** A failed renewal can only move a renewing (or already failing) row. */
export const PAST_DUE_ENTRY_STATUSES: readonly SubscriptionStatus[] = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
];

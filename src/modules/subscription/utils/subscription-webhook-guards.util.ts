import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import {
  PAST_DUE_ENTRY_STATUSES,
  SUBSCRIPTION_METADATA_KEYS,
} from '../constants/subscription-webhook.constants';

type GuardedSubscription = Pick<UserSubscription, 'status' | 'metadata'>;

/**
 * Pure ordering/terminal-state rules for webhook handlers. Creem gives no
 * delivery-order guarantee and retries for up to a day, so an event can land
 * after a newer one has already been applied.
 */

function readMetadataDate(
  subscription: GuardedSubscription,
  key: string,
): Date | undefined {
  const value: unknown = subscription.metadata?.[key];
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** True when the event was created before the last event applied to the row. */
export function isOlderThanLastAppliedEvent(
  subscription: GuardedSubscription,
  occurredAt: Date | undefined,
): boolean {
  const lastAppliedAt = readMetadataDate(
    subscription,
    SUBSCRIPTION_METADATA_KEYS.LAST_EVENT_AT,
  );
  if (!occurredAt || !lastAppliedAt) return false;
  return occurredAt.getTime() < lastAppliedAt.getTime();
}

export function isDisputed(subscription: GuardedSubscription): boolean {
  return Boolean(
    subscription.metadata?.[SUBSCRIPTION_METADATA_KEYS.DISPUTED_AT],
  );
}

/**
 * Closed for good: Creem's `canceled` is terminal, and a chargeback ends Pro
 * at once (Q18). No webhook brings such a row back to active or past_due.
 */
export function isClosedSubscription(
  subscription: GuardedSubscription,
): boolean {
  return (
    subscription.status === SubscriptionStatus.CANCELLED ||
    isDisputed(subscription)
  );
}

/** A failed renewal never reopens an expired, cancelled or paused row. */
export function canEnterPastDue(subscription: GuardedSubscription): boolean {
  return (
    PAST_DUE_ENTRY_STATUSES.includes(subscription.status) &&
    !isDisputed(subscription)
  );
}

/**
 * Metadata after applying an event: keeps what is there, records the
 * event's time when it is the newest seen, and applies `changes`
 * (`undefined` removes a key).
 */
export function withAppliedEvent(
  subscription: GuardedSubscription,
  occurredAt: Date | undefined,
  changes: Record<string, unknown> = {},
): Record<string, unknown> {
  const metadata: Record<string, unknown> = {
    ...(subscription.metadata ?? {}),
  };
  if (occurredAt && !isOlderThanLastAppliedEvent(subscription, occurredAt)) {
    metadata[SUBSCRIPTION_METADATA_KEYS.LAST_EVENT_AT] =
      occurredAt.toISOString();
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) {
      delete metadata[key];
    } else {
      metadata[key] = value;
    }
  }
  return metadata;
}

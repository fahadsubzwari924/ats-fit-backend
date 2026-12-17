import { SubscriptionStatus } from '../../modules/subscription/enums/subscription-status.enum';

/** What the user types in the delete dialog (`DELETE /users/me`). */
export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE';

/**
 * Subscription states that still charge, so the account can't be deleted
 * until Pro is cancelled: renewing, or retrying a failed payment. A
 * cancelled Pro with paid days left (`scheduled_cancel`) does not block:
 * those days end with the account. A paused Pro does not block either: the
 * deletion cancels it at Creem first (`PausedProCancellationService`).
 */
export const SUBSCRIPTION_STATUSES_BLOCKING_DELETION: readonly SubscriptionStatus[] =
  [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE];

/** Creem statuses that mean the subscription can never charge again. */
export const CREEM_CLOSED_SUBSCRIPTION_STATUSES: readonly string[] = [
  'canceled',
  'expired',
];

/**
 * Taken first by the erasure transaction. A writer that holds
 * `LOCK_ACCOUNT_FOR_OWNED_WRITE_SQL` makes it wait, and it makes later
 * writers wait until the account is gone.
 */
export const LOCK_ACCOUNT_FOR_ERASURE_SQL =
  'SELECT id, email, full_name FROM users WHERE id = $1 FOR UPDATE';

/**
 * Taken by a background writer before it inserts a row the user owns into a
 * table with no FK to `users` (`resume_generations.user_id`,
 * `usage_tracking.user_id`). No row means the account was deleted.
 */
export const LOCK_ACCOUNT_FOR_OWNED_WRITE_SQL =
  'SELECT id FROM users WHERE id = $1 FOR KEY SHARE';

/** What an anonymised `payment_history.payment_gateway_response` holds. */
export const ANONYMISED_GATEWAY_RESPONSE = { anonymized: true } as const;

/** `payment_history.metadata` keys that hold an email (gdpr-readiness §4). */
export const PAYMENT_METADATA_PERSONAL_KEYS: readonly string[] = [
  'emailMismatch',
];

/** Domain of the placeholder email written over a deleted user's beta invite. */
export const ERASED_INVITE_EMAIL_DOMAIN = 'erased.invalid';

export const ACCOUNT_DELETED_EMAIL_SUBJECT = 'Your Tairly account is deleted';

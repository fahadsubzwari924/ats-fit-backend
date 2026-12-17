import { Currency } from '../../enums/payment.enum';
import { CreemEventType } from '../enums/creem-events.enum';
import {
  CreemAmountLocation,
  CreemChargeAmount,
} from '../interfaces/creem-charge-amount.interface';

/**
 * Field readers for raw Creem webhook bodies.
 *
 * Creem sends webhook JSON in snake_case (`last_transaction_id`,
 * `current_period_start_date`, `canceled_at`; see
 * https://docs.creem.io/code/webhooks). The SDK's typed entities are
 * camelCase, which is what this parser originally read, so on a real
 * delivery those fields were always missing. Every read tries the snake_case
 * key first and the camelCase key second (older fixtures and tests).
 */

/** Largest amount `payment_history.amount numeric(10,2)` can hold, in cents. */
const MAX_AMOUNT_CENTS = 9_999_999_999;

const KNOWN_CURRENCIES: ReadonlySet<string> = new Set(Object.values(Currency));

/**
 * Where the amount actually charged (or refunded / disputed) lives, per
 * event. `amount_paid` is what the card was charged, tax included; `amount`
 * is the pre-tax fallback. Events not listed carry no transaction amount
 * (`subscription.past_due` / `subscription.unpaid` only have the product's
 * list price), so the caller falls back to the plan price.
 */
const AMOUNT_LOCATIONS: ReadonlyMap<string, CreemAmountLocation> = new Map([
  [
    CreemEventType.SUBSCRIPTION_PAID,
    {
      path: ['last_transaction'],
      amountKeys: ['amount_paid', 'amount'],
      currencyKey: 'currency',
    },
  ],
  [
    CreemEventType.CHECKOUT_COMPLETED,
    {
      path: ['order'],
      amountKeys: ['amount_paid', 'amount'],
      currencyKey: 'currency',
    },
  ],
  [
    CreemEventType.REFUND_CREATED,
    {
      path: [],
      amountKeys: ['refund_amount'],
      currencyKey: 'refund_currency',
    },
  ],
  [
    CreemEventType.DISPUTE_CREATED,
    { path: [], amountKeys: ['amount'], currencyKey: 'currency' },
  ],
]);

function toCamelCase(snakeKey: string): string {
  return snakeKey.replace(/_([a-z])/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Reads `snakeKey`, falling back to its camelCase spelling. Own keys only. */
export function readCreemField(
  source: Record<string, unknown>,
  snakeKey: string,
): unknown {
  const camelKey = toCamelCase(snakeKey);
  if (Object.prototype.hasOwnProperty.call(source, snakeKey)) {
    return source[snakeKey];
  }
  if (Object.prototype.hasOwnProperty.call(source, camelKey)) {
    return source[camelKey];
  }
  return undefined;
}

/** A non-empty string field, snake_case first. */
export function readCreemString(
  source: Record<string, unknown>,
  snakeKey: string,
): string | undefined {
  const value = readCreemField(source, snakeKey);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * The amount on a Creem payload for the events that carry one, or
 * `undefined` when absent or not a sane integer amount in a known currency
 * (the caller then falls back to the plan price, never to a guess).
 */
export function extractCreemChargeAmount(
  eventType: string,
  object: Record<string, unknown>,
): CreemChargeAmount | undefined {
  const location = AMOUNT_LOCATIONS.get(eventType);
  if (!location) return undefined;

  let source: Record<string, unknown> | undefined = object;
  for (const key of location.path) {
    source = source && asRecord(readCreemField(source, key));
  }
  if (!source) return undefined;

  const amountCents = location.amountKeys
    .map((key) => readCreemField(source, key))
    .find((value) => value !== null && value !== undefined);
  const currency = readCreemField(source, location.currencyKey);

  const isValidAmount =
    typeof amountCents === 'number' &&
    Number.isInteger(amountCents) &&
    amountCents >= 0 &&
    amountCents <= MAX_AMOUNT_CENTS;
  const normalizedCurrency =
    typeof currency === 'string' ? currency.toUpperCase() : undefined;
  if (
    !isValidAmount ||
    !normalizedCurrency ||
    !KNOWN_CURRENCIES.has(normalizedCurrency)
  ) {
    return undefined;
  }

  return { amountCents, currency: normalizedCurrency as Currency };
}

/**
 * The checkout metadata we set (`user_id`, `plan_id`). Subscription events
 * carry it on `object.metadata`; refund and dispute events only on the
 * nested `object.subscription` / `object.checkout`.
 */
export function extractCreemMetadata(
  object: Record<string, unknown>,
): Record<string, unknown> {
  const candidates = [
    object.metadata,
    asRecord(object.subscription)?.metadata,
    asRecord(object.checkout)?.metadata,
  ];
  const metadata = candidates
    .map(asRecord)
    .find((candidate) => candidate && Object.keys(candidate).length > 0);
  return metadata ?? {};
}

/** Envelope `created_at` (epoch ms per Creem's docs, or an ISO string). */
export function parseCreemEventTime(value: unknown): Date | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

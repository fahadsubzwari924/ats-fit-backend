import { Currency } from '../../enums/payment.enum';
import { CreemEventType } from '../enums/creem-events.enum';
import {
  CreemChargeAmount,
  CreemChargeAmountReader,
} from '../interfaces/creem-charge-amount.interface';
import { asRecord, readCreemField } from './creem-payload-fields';

/**
 * Pre-tax amounts (owner decision, S6) from Creem webhook payloads, per
 * https://docs.creem.io/code/webhooks. A transaction / order carries
 * `amount` (the price BEFORE any discount), `amount_paid` (after discount,
 * tax included) and `tax_amount`, so the pre-tax price actually charged is
 * `amount_paid - tax_amount`; `amount` is only the fallback when those are
 * missing. Refund and dispute amounts are tax-inclusive, so they are scaled
 * by the refunded transaction's pre-tax share.
 */

/** Largest amount `payment_history.amount numeric(10,2)` can hold, in cents. */
const MAX_AMOUNT_CENTS = 9_999_999_999;

const KNOWN_CURRENCIES: ReadonlySet<string> = new Set(Object.values(Currency));

function asCents(value: unknown): number | undefined {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_AMOUNT_CENTS
    ? value
    : undefined;
}

/** `amount_paid - tax_amount`, else `amount`, on a transaction or order. */
function preTaxCharged(source: Record<string, unknown>): number | undefined {
  const amountPaid = asCents(readCreemField(source, 'amount_paid'));
  const taxAmount = asCents(readCreemField(source, 'tax_amount'));
  if (amountPaid !== undefined && taxAmount !== undefined) {
    return amountPaid >= taxAmount ? amountPaid - taxAmount : undefined;
  }
  return asCents(readCreemField(source, 'amount'));
}

/**
 * A tax-inclusive refund/dispute amount scaled to pre-tax using the
 * transaction it reverses; unchanged when the transaction lacks the fields.
 */
function preTaxShare(
  grossCents: unknown,
  transaction: Record<string, unknown> | undefined,
): number | undefined {
  const gross = asCents(grossCents);
  if (gross === undefined || !transaction) return gross;
  const amountPaid = asCents(readCreemField(transaction, 'amount_paid'));
  const taxAmount = asCents(readCreemField(transaction, 'tax_amount'));
  if (!amountPaid || taxAmount === undefined || taxAmount > amountPaid) {
    return gross;
  }
  return Math.round((gross * (amountPaid - taxAmount)) / amountPaid);
}

function chargeReader(key: string): CreemChargeAmountReader {
  return (object) => {
    const source = asRecord(readCreemField(object, key));
    return source
      ? {
          amountCents: preTaxCharged(source),
          currency: readCreemField(source, 'currency'),
        }
      : undefined;
  };
}

function reversalReader(
  amountKey: string,
  currencyKey: string,
): CreemChargeAmountReader {
  return (object) => ({
    amountCents: preTaxShare(
      readCreemField(object, amountKey),
      asRecord(readCreemField(object, 'transaction')),
    ),
    currency: readCreemField(object, currencyKey),
  });
}

/** Events not listed carry no transaction amount (past_due, unpaid, ...). */
const AMOUNT_READERS: ReadonlyMap<string, CreemChargeAmountReader> = new Map([
  [CreemEventType.SUBSCRIPTION_PAID, chargeReader('last_transaction')],
  [CreemEventType.CHECKOUT_COMPLETED, chargeReader('order')],
  [
    CreemEventType.REFUND_CREATED,
    reversalReader('refund_amount', 'refund_currency'),
  ],
  [CreemEventType.DISPUTE_CREATED, reversalReader('amount', 'currency')],
]);

/**
 * The pre-tax amount on a Creem payload for the events that carry one, or
 * `undefined` when absent or not a sane amount in a known currency (the
 * caller then falls back, never guesses).
 */
export function extractCreemChargeAmount(
  eventType: string,
  object: Record<string, unknown>,
): CreemChargeAmount | undefined {
  const read = AMOUNT_READERS.get(eventType)?.(object);
  const amountCents = asCents(read?.amountCents);
  const currency =
    typeof read?.currency === 'string' ? read.currency.toUpperCase() : '';
  if (amountCents === undefined || !KNOWN_CURRENCIES.has(currency)) {
    return undefined;
  }
  return { amountCents, currency: currency as Currency };
}

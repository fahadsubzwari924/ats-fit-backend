import { Currency } from '../../enums/payment.enum';

/** Money read from a Creem webhook payload: integer minor units (cents). */
export interface CreemChargeAmount {
  amountCents: number;
  currency: Currency;
}

/** Reads one event's pre-tax amount and currency from its `object`. */
export type CreemChargeAmountReader = (
  object: Record<string, unknown>,
) => { amountCents: unknown; currency: unknown } | undefined;

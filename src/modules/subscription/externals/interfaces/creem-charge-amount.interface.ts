import { Currency } from '../../enums/payment.enum';

/** Money read from a Creem webhook payload: integer minor units (cents). */
export interface CreemChargeAmount {
  amountCents: number;
  currency: Currency;
}

/** Where a Creem event carries its amount: the object path and its keys. */
export interface CreemAmountLocation {
  /** Snake_case path of nested objects under `object` (empty = `object`). */
  path: readonly string[];
  amountKeys: readonly string[];
  currencyKey: string;
}

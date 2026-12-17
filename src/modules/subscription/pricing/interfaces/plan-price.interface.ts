import { PriceSource } from '../enums/price-source.enum';

/** A plan's amount, in integer minor units, with where it came from. */
export interface PlanPrice {
  amountCents: number;
  currency: string;
  source: PriceSource;
}

/** The founding amount and the regular amount it replaces. */
export interface FoundingOfferPrices {
  founding: PlanPrice;
  regular: PlanPrice;
}

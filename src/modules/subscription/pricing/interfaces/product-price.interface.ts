import { BillingCycle } from '../../enums/billing-cycle.enum';

/** A product's amount as the payment provider reports it. */
export interface ProductPrice {
  /** Integer minor units (cents). */
  amountCents: number;
  currency: string;
  /** null when the provider's period is not one we sell. */
  billingCycle: BillingCycle | null;
}

/** Port to the provider's product catalog (read-only). */
export interface ProductPriceCatalog {
  getProductPrice(productId: string): Promise<ProductPrice>;
}

export const PRODUCT_PRICE_CATALOG = Symbol('ProductPriceCatalog');

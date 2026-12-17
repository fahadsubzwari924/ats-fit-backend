import { Injectable } from '@nestjs/common';
import { CreemService } from '../../externals/services/creem.service';
import { BillingCycle } from '../../enums/billing-cycle.enum';
import { PRICING_CONSTANTS } from '../constants/pricing.constants';
import {
  ProductPrice,
  ProductPriceCatalog,
} from '../interfaces/product-price.interface';

const CREEM_BILLING_PERIODS: Readonly<Record<string, BillingCycle>> = {
  'every-month': BillingCycle.MONTHLY,
  'every-year': BillingCycle.YEARLY,
};

/** Reads product amounts from Creem (GET /products). Never writes. */
@Injectable()
export class CreemProductPriceCatalog implements ProductPriceCatalog {
  constructor(private readonly creemService: CreemService) {}

  async getProductPrice(productId: string): Promise<ProductPrice> {
    const product = await this.creemService.getProduct(
      productId,
      PRICING_CONSTANTS.PROVIDER_TIMEOUT_MS,
    );

    if (!Number.isInteger(product.price) || product.price < 0) {
      throw new Error(
        `Creem product ${productId} returned an unusable price (${String(product.price)})`,
      );
    }
    if (!product.currency) {
      throw new Error(`Creem product ${productId} returned no currency`);
    }

    return {
      amountCents: product.price,
      currency: product.currency.toUpperCase(),
      billingCycle: CREEM_BILLING_PERIODS[product.billingPeriod] ?? null,
    };
  }
}

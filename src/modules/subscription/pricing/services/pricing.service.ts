import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type IORedis from 'ioredis';
import { SubscriptionPlan } from '../../../../database/entities/subscription-plan.entity';
import { PRICING_CONSTANTS } from '../constants/pricing.constants';
import { PriceSource } from '../enums/price-source.enum';
import { PlanPrice } from '../interfaces/plan-price.interface';
import {
  PRODUCT_PRICE_CATALOG,
  ProductPrice,
  ProductPriceCatalog,
} from '../interfaces/product-price.interface';
import {
  centsToMajorUnits,
  majorUnitsToCents,
} from '../utils/price-format.util';

/**
 * A plan's amount. The payment provider is the source of truth: it is read
 * per product, cached in Redis, and copied to `subscription_plans.price` as
 * a last-known fallback. When the provider fails the last-known value is
 * used; when nothing is known the answer is null, never a guessed number.
 */
@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);

  constructor(
    @Inject(PRODUCT_PRICE_CATALOG)
    private readonly catalog: ProductPriceCatalog,
    @Inject(PRICING_CONSTANTS.REDIS_PROVIDER_TOKEN)
    private readonly redis: IORedis,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
  ) {}

  async getPlanPrice(plan: SubscriptionPlan): Promise<PlanPrice | null> {
    const productId = plan.payment_gateway_product_id;
    const cached = await this.readCache(productId);
    if (cached) return this.fromProvider(cached);

    try {
      const productPrice = await this.catalog.getProductPrice(productId);
      this.warnOnCycleMismatch(plan, productPrice);
      await this.writeCache(productId, productPrice);
      await this.rememberLastKnown(plan, productPrice);
      return this.fromProvider(productPrice);
    } catch (error) {
      this.logger.warn(
        `Price for plan ${plan.id} (product ${productId}) unavailable from provider, using last-known value: ${(error as Error).message}`,
      );
      return this.lastKnown(plan);
    }
  }

  private fromProvider(productPrice: ProductPrice): PlanPrice {
    return {
      amountCents: productPrice.amountCents,
      currency: productPrice.currency,
      source: PriceSource.PROVIDER,
    };
  }

  private lastKnown(plan: SubscriptionPlan): PlanPrice | null {
    if (plan.price === null || plan.price === undefined || !plan.currency) {
      this.logger.error(
        `No price known for plan ${plan.id} (product ${plan.payment_gateway_product_id})`,
      );
      return null;
    }
    return {
      amountCents: majorUnitsToCents(Number(plan.price)),
      currency: plan.currency,
      source: PriceSource.LAST_KNOWN,
    };
  }

  private async rememberLastKnown(
    plan: SubscriptionPlan,
    productPrice: ProductPrice,
  ): Promise<void> {
    const price = centsToMajorUnits(productPrice.amountCents);
    const isUnchanged =
      plan.price !== null &&
      plan.price !== undefined &&
      majorUnitsToCents(Number(plan.price)) === productPrice.amountCents &&
      plan.currency === productPrice.currency;
    if (isUnchanged) return;

    try {
      await this.planRepository.update(plan.id, {
        price,
        currency: productPrice.currency,
      });
      plan.price = price;
      plan.currency = productPrice.currency;
    } catch (error) {
      this.logger.warn(
        `Could not store last-known price for plan ${plan.id}: ${(error as Error).message}`,
      );
    }
  }

  private warnOnCycleMismatch(
    plan: SubscriptionPlan,
    productPrice: ProductPrice,
  ): void {
    if (productPrice.billingCycle !== plan.billing_cycle) {
      this.logger.warn(
        `Plan ${plan.id} is ${plan.billing_cycle} but product ${plan.payment_gateway_product_id} bills ${productPrice.billingCycle ?? 'another period'}`,
      );
    }
  }

  private cacheKey(productId: string): string {
    return `${PRICING_CONSTANTS.CACHE_KEY_PREFIX}:${productId}`;
  }

  private async readCache(productId: string): Promise<ProductPrice | null> {
    try {
      const raw = await this.redis.get(this.cacheKey(productId));
      return raw ? (JSON.parse(raw) as ProductPrice) : null;
    } catch (error) {
      this.logger.warn(
        `Price cache read failed for ${productId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async writeCache(
    productId: string,
    productPrice: ProductPrice,
  ): Promise<void> {
    try {
      await this.redis.set(
        this.cacheKey(productId),
        JSON.stringify(productPrice),
        'EX',
        PRICING_CONSTANTS.CACHE_TTL_SECONDS,
      );
    } catch (error) {
      this.logger.warn(
        `Price cache write failed for ${productId}: ${(error as Error).message}`,
      );
    }
  }
}

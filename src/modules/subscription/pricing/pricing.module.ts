import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import IORedis from 'ioredis';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { CreemService } from '../externals/services/creem.service';
import { CreemProductPriceCatalog } from './catalogs/creem-product-price.catalog';
import { PRICING_CONSTANTS } from './constants/pricing.constants';
import { PRODUCT_PRICE_CATALOG } from './interfaces/product-price.interface';
import { FoundingPlanSyncService } from './services/founding-plan-sync.service';
import { FoundingPlanService } from './services/founding-plan.service';
import { PlanCatalogService } from './services/plan-catalog.service';
import { PricingService } from './services/pricing.service';

/**
 * Plan amounts from the payment provider. Kept apart from SubscriptionModule
 * (which imports UserModule) so BetaAccessModule can use it without a cycle.
 * CreemService here is its own instance; it only holds a lazy SDK client.
 */
@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([SubscriptionPlan])],
  providers: [
    {
      provide: PRICING_CONSTANTS.REDIS_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new IORedis({
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          db: config.get<number>('REDIS_DB', 0),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
        }),
    },
    CreemService,
    { provide: PRODUCT_PRICE_CATALOG, useClass: CreemProductPriceCatalog },
    PricingService,
    FoundingPlanService,
    FoundingPlanSyncService,
    PlanCatalogService,
  ],
  exports: [PricingService, FoundingPlanService, PlanCatalogService],
})
export class PricingModule {}

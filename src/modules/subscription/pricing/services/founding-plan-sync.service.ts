import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { SubscriptionPlan } from '../../../../database/entities/subscription-plan.entity';
import { BillingCycle } from '../../enums/billing-cycle.enum';
import { PRICING_CONSTANTS } from '../constants/pricing.constants';
import { PricingService } from './pricing.service';

/**
 * Keeps the founding plan row in step with `CREEM_PRO_FOUNDING_PRODUCT_ID`
 * on boot (idempotent): one active founding row for that product, a twin of
 * the active Pro Monthly plan (same features and billing cycle). Founding
 * rows for any other product are deactivated, never deleted, so webhooks for
 * existing subscriptions on them still resolve.
 */
@Injectable()
export class FoundingPlanSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FoundingPlanSyncService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    private readonly pricingService: PricingService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.syncFoundingPlan();
    } catch (error) {
      this.logger.error(
        `Founding plan sync failed: ${(error as Error).message}`,
      );
    }
  }

  async syncFoundingPlan(): Promise<SubscriptionPlan | null> {
    const productId = this.configService
      .get<string>(PRICING_CONSTANTS.FOUNDING_PRODUCT_ID_ENV)
      ?.trim();
    if (!productId) {
      this.logger.warn(
        `${PRICING_CONSTANTS.FOUNDING_PRODUCT_ID_ENV} not set; founding users pay the regular rate`,
      );
      return null;
    }

    const basePlan = await this.findProMonthlyPlan();
    if (!basePlan) {
      this.logger.error('No active Pro Monthly plan; founding plan not synced');
      return null;
    }

    const foundingPlan = await this.upsertFoundingPlan(productId, basePlan);
    await this.planRepository.update(
      { is_founding: true, payment_gateway_product_id: Not(productId) },
      { is_active: false },
    );
    await this.pricingService.getPlanPrice(foundingPlan);
    this.logger.log(
      `Founding plan ${foundingPlan.id} synced (product ${productId}, base ${basePlan.id})`,
    );
    return foundingPlan;
  }

  private async findProMonthlyPlan(): Promise<SubscriptionPlan | null> {
    return this.planRepository.findOne({
      where: {
        is_active: true,
        is_founding: false,
        billing_cycle: BillingCycle.MONTHLY,
      },
      order: { created_at: 'ASC' },
    });
  }

  private async upsertFoundingPlan(
    productId: string,
    basePlan: SubscriptionPlan,
  ): Promise<SubscriptionPlan> {
    const existing = await this.planRepository.findOne({
      where: { payment_gateway_product_id: productId },
    });
    if (existing && !existing.is_founding) {
      throw new Error(
        `Product ${productId} already belongs to regular plan ${existing.id}`,
      );
    }

    const foundingPlan = existing ?? this.planRepository.create();
    Object.assign(foundingPlan, {
      plan_name: `${basePlan.plan_name}${PRICING_CONSTANTS.FOUNDING_PLAN_NAME_SUFFIX}`,
      description: basePlan.description,
      currency: foundingPlan.currency ?? basePlan.currency,
      payment_gateway_product_id: productId,
      billing_cycle: basePlan.billing_cycle,
      features: basePlan.features,
      is_active: true,
      is_founding: true,
      base_plan_id: basePlan.id,
    });
    return this.planRepository.save(foundingPlan);
  }
}

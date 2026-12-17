import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionPlan } from '../../../../database/entities/subscription-plan.entity';
import { PublicPlanResponseDto } from '../dtos/public-plan-response.dto';
import { PlanPrice } from '../interfaces/plan-price.interface';
import { formatPrice } from '../utils/price-format.util';
import { FoundingPlanService } from './founding-plan.service';
import { PricingService } from './pricing.service';

/**
 * The plans people can buy, priced from the payment provider. Founding rows
 * are never listed: for a founding user the regular plan they replace shows
 * the founding amount as `priceCents` and the regular one as `standard*`.
 */
@Injectable()
export class PlanCatalogService {
  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    private readonly pricingService: PricingService,
    private readonly foundingPlanService: FoundingPlanService,
  ) {}

  async listPlans(
    isFoundingRateLocked: boolean,
  ): Promise<PublicPlanResponseDto[]> {
    const plans = await this.planRepository.find({
      where: { is_active: true, is_founding: false },
      order: { created_at: 'ASC' },
    });
    return Promise.all(
      plans.map((plan) => this.toPlanResponse(plan, isFoundingRateLocked)),
    );
  }

  private async toPlanResponse(
    plan: SubscriptionPlan,
    isFoundingRateLocked: boolean,
  ): Promise<PublicPlanResponseDto> {
    const regularPrice = await this.pricingService.getPlanPrice(plan);
    const foundingPrice = isFoundingRateLocked
      ? await this.findFoundingPrice(plan)
      : null;
    const shownPrice = foundingPrice ?? regularPrice;
    const displayPrice = this.format(shownPrice);

    return {
      id: plan.id,
      name: plan.plan_name,
      billingCycle: plan.billing_cycle,
      priceCents: shownPrice?.amountCents ?? null,
      currency: shownPrice?.currency ?? null,
      displayPrice,
      ...(foundingPrice && regularPrice
        ? {
            standardPriceCents: regularPrice.amountCents,
            standardDisplayPrice: this.format(regularPrice),
          }
        : {}),
      isFoundingRate: foundingPrice !== null,
      features: plan.features ?? [],
      plan_name: plan.plan_name,
      description: plan.description,
      price: displayPrice,
      billing_cycle: plan.billing_cycle,
      is_active: plan.is_active,
    };
  }

  private async findFoundingPrice(
    plan: SubscriptionPlan,
  ): Promise<PlanPrice | null> {
    const foundingPlan =
      await this.foundingPlanService.findActiveFoundingPlanFor(plan.id);
    return foundingPlan ? this.pricingService.getPlanPrice(foundingPlan) : null;
  }

  private format(planPrice: PlanPrice | null): string | null {
    return planPrice
      ? formatPrice(planPrice.amountCents, planPrice.currency)
      : null;
  }
}

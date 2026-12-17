import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionPlan } from '../../../../database/entities/subscription-plan.entity';
import { FoundingOfferPrices } from '../interfaces/plan-price.interface';
import { PricingService } from './pricing.service';

/**
 * The founding rate is its own provider product, stored as a plan row with
 * `is_founding = true` pointing at the regular plan it stands in for
 * (`base_plan_id`, Pro Monthly). Founding users pay it; everyone else pays
 * the base plan. Both grant exactly the same Pro.
 */
@Injectable()
export class FoundingPlanService {
  private readonly logger = new Logger(FoundingPlanService.name);

  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    private readonly pricingService: PricingService,
  ) {}

  /** The active founding twin of `basePlanId`, if one is configured. */
  async findActiveFoundingPlanFor(
    basePlanId: string,
  ): Promise<SubscriptionPlan | null> {
    return this.planRepository.findOne({
      where: { base_plan_id: basePlanId, is_founding: true, is_active: true },
    });
  }

  /**
   * The plan a checkout should charge. A founding row requested directly is
   * normalised to its base plan first, so nobody can buy the founding rate
   * by posting its id.
   */
  async resolveCheckoutPlan(
    requestedPlan: SubscriptionPlan,
    isFoundingRateLocked: boolean,
  ): Promise<SubscriptionPlan> {
    const basePlan = await this.toBasePlan(requestedPlan);
    if (!isFoundingRateLocked) return basePlan;

    const foundingPlan = await this.findActiveFoundingPlanFor(basePlan.id);
    if (!foundingPlan) {
      this.logger.warn(
        `Founding user checking out plan ${basePlan.id} but no founding plan is configured; charging the regular plan`,
      );
      return basePlan;
    }
    return foundingPlan;
  }

  /**
   * The founding and regular amounts, or null when either is unknown (the
   * caller must then not quote a price).
   */
  async getFoundingOfferPrices(): Promise<FoundingOfferPrices | null> {
    const foundingPlan = await this.planRepository.findOne({
      where: { is_founding: true, is_active: true },
      order: { updated_at: 'DESC' },
    });
    if (!foundingPlan?.base_plan_id) {
      this.logger.warn('No active founding plan configured');
      return null;
    }
    const basePlan = await this.planRepository.findOne({
      where: { id: foundingPlan.base_plan_id },
    });
    if (!basePlan) return null;

    const [founding, regular] = await Promise.all([
      this.pricingService.getPlanPrice(foundingPlan),
      this.pricingService.getPlanPrice(basePlan),
    ]);
    return founding && regular ? { founding, regular } : null;
  }

  private async toBasePlan(plan: SubscriptionPlan): Promise<SubscriptionPlan> {
    if (!plan.is_founding || !plan.base_plan_id) return plan;
    const basePlan = await this.planRepository.findOne({
      where: { id: plan.base_plan_id },
    });
    return basePlan ?? plan;
  }
}

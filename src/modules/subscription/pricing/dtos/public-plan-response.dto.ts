import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../../enums/billing-cycle.enum';
import { PlanFeature } from '../../../../shared/types/plan-feature.type';

/**
 * One plan on GET /subscriptions/plans. Amounts come from the payment
 * provider; `priceCents`/`displayPrice` are null when no amount is known.
 */
export class PublicPlanResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: BillingCycle })
  billingCycle: BillingCycle;

  @ApiProperty({ nullable: true, description: 'Integer minor units' })
  priceCents: number | null;

  @ApiProperty({ nullable: true })
  currency: string | null;

  @ApiProperty({ nullable: true, example: '$8' })
  displayPrice: string | null;

  @ApiPropertyOptional({ description: 'Regular amount, founding users only' })
  standardPriceCents?: number;

  @ApiPropertyOptional({ example: '$12' })
  standardDisplayPrice?: string;

  @ApiProperty()
  isFoundingRate: boolean;

  @ApiProperty({
    nullable: true,
    example: 38,
    description:
      'Yearly plan only: whole percent saved against twelve months of the monthly price this caller would pay. Null when not computable or not cheaper.',
  })
  savingsPercent: number | null;

  @ApiProperty({ type: 'array', isArray: true })
  features: PlanFeature[];

  /** @deprecated use `name` */
  @ApiProperty({ deprecated: true })
  plan_name: string;

  /** @deprecated */
  @ApiProperty({ deprecated: true })
  description: string;

  /** @deprecated use `displayPrice` */
  @ApiProperty({ deprecated: true, nullable: true, example: '$8' })
  price: string | null;

  /** @deprecated use `billingCycle` */
  @ApiProperty({ deprecated: true, enum: BillingCycle })
  billing_cycle: BillingCycle;

  /** @deprecated always true here */
  @ApiProperty({ deprecated: true })
  is_active: boolean;
}

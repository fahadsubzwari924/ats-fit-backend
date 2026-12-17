import {
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsArray,
  IsIn,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums';
import { PlanFeature } from '../../../shared/types/plan-feature.type';

export class CreateSubscriptionPlanDto {
  @ApiProperty({ description: 'Name of the subscription plan' })
  @IsString()
  plan_name: string;

  @ApiProperty({ description: 'Description of what the plan includes' })
  @IsString()
  description: string;

  @ApiPropertyOptional({
    description:
      'Last-known price only; the payment provider is the source of truth',
  })
  @IsOptional()
  @IsNumber()
  price?: number;

  @ApiPropertyOptional({ description: 'Currency code (default: USD)' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiProperty({
    description: 'Payment gateway product ID for the plan',
    example: '1012063',
  })
  payment_gateway_product_id: string;

  @ApiPropertyOptional({
    description:
      'Feature bullets: strings or { title, subitems[] } for nested lines',
  })
  @IsOptional()
  @IsArray()
  features?: PlanFeature[];

  @ApiPropertyOptional({
    description: 'Billing cycle for the plan',
    enum: ['monthly', 'yearly', 'one-time'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['monthly', 'yearly', 'one-time'])
  billing_cycle?: string;
}

export class UpdateSubscriptionPlanDto {
  @ApiPropertyOptional({ description: 'Name of the subscription plan' })
  @IsOptional()
  @IsString()
  plan_name?: string;

  @ApiPropertyOptional({ description: 'Description of what the plan includes' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Price of the subscription plan' })
  @IsOptional()
  @IsNumber()
  price?: number;

  @ApiPropertyOptional({ description: 'Currency code' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({
    description: 'Payment gateway product ID',
    example: '1012063',
  })
  @IsOptional()
  @IsString()
  payment_gateway_product_id?: string;
  @ApiPropertyOptional({
    description:
      'Feature bullets: strings or { title, subitems[] } for nested lines',
  })
  @IsOptional()
  @IsArray()
  features?: PlanFeature[];

  @ApiPropertyOptional({
    description: 'Billing cycle for the plan',
    enum: BillingCycle,
  })
  @IsOptional()
  @IsEnum(BillingCycle)
  billing_cycle?: BillingCycle;

  @ApiPropertyOptional({ description: 'Whether the plan is active' })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class SubscriptionPlanResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  plan_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ nullable: true })
  price: number | null;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  payment_gateway_product_id: string;

  @ApiProperty()
  is_active: boolean;

  @ApiProperty({
    description:
      'Feature bullets: strings or { title, subitems[] } for nested lines',
    type: 'array',
    isArray: true,
  })
  features: PlanFeature[];

  @ApiProperty({ enum: BillingCycle })
  billing_cycle: BillingCycle;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}

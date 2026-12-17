import { ApiProperty } from '@nestjs/swagger';
import { ChargeOutcome } from '../enums/subscription-overview.enum';
import {
  PaymentList,
  PaymentListItem,
} from '../interfaces/payment-list.interface';

export class PaymentListItemDto implements PaymentListItem {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: '2026-12-01T10:30:00.000Z' })
  date: Date;

  @ApiProperty({ example: 'Pro, monthly' })
  description: string;

  @ApiProperty({
    example: 12,
    description: 'Positive; for a refund, the amount refunded',
  })
  amount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;

  @ApiProperty({ enum: ChargeOutcome, example: ChargeOutcome.PAID })
  status: ChargeOutcome;
}

export class PaymentListResponseDto implements PaymentList {
  @ApiProperty({ type: [PaymentListItemDto] })
  items: PaymentListItemDto[];
}

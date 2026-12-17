import { ChargeOutcome } from '../enums/subscription-overview.enum';

/**
 * One row of `GET /subscriptions/payment-history`. Never carries gateway ids
 * or the stored gateway payload.
 */
export interface PaymentListItem {
  id: string;
  date: Date;
  /** "Pro, monthly", "Refund, Pro monthly". */
  description: string;
  /** Positive; for a refund it is the amount refunded. */
  amount: number;
  currency: string;
  status: ChargeOutcome;
}

export interface PaymentList {
  items: PaymentListItem[];
}

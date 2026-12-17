import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { ChargeOutcome } from '../enums/subscription-overview.enum';
import {
  BILLING_CYCLE_LABELS,
  PAID_PLAN_LABEL,
  PAYMENT_LIST_OUTCOME_BY_EVENT,
  REFUND_LABEL,
} from '../constants/payment-list.constants';
import { PaymentListItem } from '../interfaces/payment-list.interface';

type PaymentListRow = Pick<
  PaymentHistory,
  'id' | 'created_at' | 'amount' | 'currency' | 'event_type'
> &
  Partial<Pick<PaymentHistory, 'event_occurred_at'>> & {
    subscription_plan?: Pick<SubscriptionPlan, 'billing_cycle'> | null;
  };

/** "Pro, monthly" / "Refund, Pro monthly"; "Pro" when the cycle is unknown. */
export function describePayment(
  outcome: ChargeOutcome,
  plan: Pick<SubscriptionPlan, 'billing_cycle'> | null | undefined,
): string {
  const cycle = plan?.billing_cycle
    ? BILLING_CYCLE_LABELS[plan.billing_cycle]
    : undefined;
  if (outcome === ChargeOutcome.REFUNDED) {
    return [
      REFUND_LABEL,
      [PAID_PLAN_LABEL, cycle].filter(Boolean).join(' '),
    ].join(', ');
  }
  return [PAID_PLAN_LABEL, cycle].filter(Boolean).join(', ');
}

/** `null` for a row whose event type the payments list doesn't show. */
export function toPaymentListItem(row: PaymentListRow): PaymentListItem | null {
  const status = row.event_type
    ? PAYMENT_LIST_OUTCOME_BY_EVENT.get(row.event_type)
    : undefined;
  if (!status) return null;

  return {
    id: row.id,
    date: row.event_occurred_at ?? row.created_at,
    description: describePayment(status, row.subscription_plan),
    amount: Math.abs(Number(row.amount)),
    currency: row.currency,
    status,
  };
}

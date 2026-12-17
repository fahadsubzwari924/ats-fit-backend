import {
  describePayment,
  toPaymentListItem,
} from '../utils/payment-list.mapper';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { ChargeOutcome } from '../enums/subscription-overview.enum';

const row = (eventType: string | null, amount = '12.00') => ({
  id: 'row-1',
  created_at: new Date('2026-12-01T00:00:00Z'),
  amount: amount as unknown as number,
  currency: 'USD',
  event_type: eventType,
  subscription_plan: { billing_cycle: BillingCycle.MONTHLY },
});

describe('payment list mapper', () => {
  it('describes charges and refunds from the plan', () => {
    const monthly = { billing_cycle: BillingCycle.MONTHLY };
    const yearly = { billing_cycle: BillingCycle.YEARLY };
    expect(describePayment(ChargeOutcome.PAID, monthly)).toBe('Pro, monthly');
    expect(describePayment(ChargeOutcome.FAILED, yearly)).toBe('Pro, yearly');
    expect(describePayment(ChargeOutcome.REFUNDED, monthly)).toBe(
      'Refund, Pro monthly',
    );
    expect(describePayment(ChargeOutcome.PAID, null)).toBe('Pro');
    expect(describePayment(ChargeOutcome.REFUNDED, null)).toBe('Refund, Pro');
  });

  it('maps paid / past_due / refund events to paid / failed / refunded', () => {
    expect(toPaymentListItem(row('subscription.paid'))?.status).toBe('paid');
    expect(toPaymentListItem(row('subscription.past_due'))?.status).toBe(
      'failed',
    );
    expect(toPaymentListItem(row('refund.created'))?.status).toBe('refunded');
  });

  it('drops lifecycle events and rows with no event type', () => {
    for (const eventType of [
      'checkout.completed',
      'subscription.active',
      'subscription.canceled',
      'subscription.update',
      'subscription.unpaid',
      'dispute.created',
      null,
    ]) {
      expect(toPaymentListItem(row(eventType))).toBeNull();
    }
  });

  it("dates a row by the gateway's event time, else when it was stored", () => {
    const occurredAt = new Date('2026-11-30T23:59:00Z');
    expect(
      toPaymentListItem({
        ...row('subscription.paid'),
        event_occurred_at: occurredAt,
      })?.date,
    ).toBe(occurredAt);
    expect(toPaymentListItem(row('subscription.paid'))?.date).toEqual(
      new Date('2026-12-01T00:00:00Z'),
    );
  });

  it('returns exactly the documented keys, amount as a positive number', () => {
    const item = toPaymentListItem(row('refund.created', '-9.60'));

    expect(Object.keys(item ?? {}).sort()).toEqual(
      ['amount', 'currency', 'date', 'description', 'id', 'status'].sort(),
    );
    expect(item?.amount).toBe(9.6);
  });
});

/**
 * CreemWebhookParser against Creem's documented snake_case webhook bodies
 * (https://docs.creem.io/code/webhooks), trimmed to the fields we read.
 */
import { CreemWebhookParser } from '../externals/webhooks/creem-webhook-parser';
import { PaymentEventType } from '../enums/payment-event-type.enum';

const subscriptionObject = {
  id: 'sub_6pC2lNB6joCRQIZ1aMrTpi',
  object: 'subscription',
  product: { id: 'prod_monthly', price: 1200, currency: 'USD' },
  customer: { id: 'cust_1', email: 'payer@example.test' },
  status: 'active',
  current_period_start_date: '2026-12-12T11:58:38.000Z',
  current_period_end_date: '2027-01-12T11:58:38.000Z',
  canceled_at: null,
  metadata: { user_id: 'user-1', plan_id: 'plan-1' },
  mode: 'test',
};

function parse(eventType: string, object: Record<string, unknown>) {
  return CreemWebhookParser.parse(
    JSON.parse(
      JSON.stringify({
        id: `evt_${eventType}`,
        eventType,
        created_at: 1797076718000,
        object,
      }),
    ),
  );
}

describe('CreemWebhookParser (snake_case bodies)', () => {
  it('subscription.paid: transaction id, period dates, event time and the amount paid', () => {
    const event = parse('subscription.paid', {
      ...subscriptionObject,
      last_transaction_id: 'tran_paid',
      last_transaction: {
        id: 'tran_paid',
        amount: 960,
        amount_paid: 1162,
        currency: 'USD',
      },
    });

    expect(event.type).toBe(PaymentEventType.SUBSCRIPTION_RENEWED);
    expect(event.gatewayTransactionId).toBe('tran_paid');
    expect(event.periodStart?.toISOString()).toBe('2026-12-12T11:58:38.000Z');
    expect(event.periodEnd?.toISOString()).toBe('2027-01-12T11:58:38.000Z');
    expect(event.occurredAt?.getTime()).toBe(1797076718000);
    expect(event.amountCents).toBe(1162);
    expect(event.currency).toBe('USD');
    expect(event.metadata).toEqual({ user_id: 'user-1', plan_id: 'plan-1' });
  });

  it('subscription.paid falls back to last_transaction.amount when amount_paid is absent', () => {
    const event = parse('subscription.paid', {
      ...subscriptionObject,
      last_transaction: { amount: 960, currency: 'usd' },
    });

    expect(event.amountCents).toBe(960);
    expect(event.currency).toBe('USD');
  });

  it('subscription.past_due: payment failed, no transaction amount in the payload', () => {
    const event = parse('subscription.past_due', {
      ...subscriptionObject,
      status: 'past_due',
    });

    expect(event.type).toBe(PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED);
    expect(event.amountCents).toBeUndefined();
    expect(event.currency).toBeUndefined();
  });

  it('subscription.unpaid maps to SUBSCRIPTION_UNPAID (not UNKNOWN)', () => {
    const event = parse('subscription.unpaid', {
      ...subscriptionObject,
      status: 'unpaid',
    });

    expect(event.type).toBe(PaymentEventType.SUBSCRIPTION_UNPAID);
    expect(event.gatewaySubscriptionId).toBe(subscriptionObject.id);
  });

  it('subscription.canceled reads canceled_at', () => {
    const event = parse('subscription.canceled', {
      ...subscriptionObject,
      status: 'canceled',
      canceled_at: '2026-12-20T10:00:00.000Z',
    });

    expect(event.cancelledAt?.toISOString()).toBe('2026-12-20T10:00:00.000Z');
  });

  it('refund.created: refund_amount, and metadata from the nested subscription', () => {
    const event = parse('refund.created', {
      id: 'ref_1',
      object: 'refund',
      status: 'succeeded',
      refund_amount: 1162,
      refund_currency: 'EUR',
      transaction: { id: 'tran_paid', amount_paid: 1162 },
      subscription: { id: 'sub_1', metadata: { user_id: 'user-1' } },
      customer: { id: 'cust_1', email: 'payer@example.test' },
    });

    expect(event.type).toBe(PaymentEventType.PAYMENT_REFUNDED);
    expect(event.amountCents).toBe(1162);
    expect(event.currency).toBe('EUR');
    expect(event.gatewayTransactionId).toBe('tran_paid');
    expect(event.gatewaySubscriptionId).toBe('sub_1');
    expect(event.metadata).toEqual({ user_id: 'user-1' });
  });

  it('dispute.created: the disputed amount', () => {
    const event = parse('dispute.created', {
      id: 'disp_1',
      object: 'dispute',
      amount: 1331,
      currency: 'EUR',
      transaction: { id: 'tran_paid' },
      subscription: { id: 'sub_1' },
    });

    expect(event.type).toBe(PaymentEventType.PAYMENT_DISPUTED);
    expect(event.amountCents).toBe(1331);
    expect(event.gatewaySubscriptionId).toBe('sub_1');
  });

  it('ignores an amount that is not a whole number of cents or an unknown currency', () => {
    expect(
      parse('dispute.created', { amount: 12.5, currency: 'EUR' }).amountCents,
    ).toBeUndefined();
    expect(
      parse('dispute.created', { amount: 1200, currency: 'XXX' }).amountCents,
    ).toBeUndefined();
    expect(
      parse('dispute.created', { amount: -5, currency: 'EUR' }).amountCents,
    ).toBeUndefined();
  });
});

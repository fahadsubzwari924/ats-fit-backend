/**
 * PaymentListService against a REAL local Postgres (same harness as
 * `payment-history.service.spec.ts`), with rows written by the real
 * webhook claim so `event_type` and amounts are what production stores.
 */
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { PaymentListService } from '../services/payment-list.service';
import { PaymentHistoryService } from '../services/payment-history.service';
import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { User } from '../../../database/entities/user.entity';
import { PaymentEventType } from '../enums/payment-event-type.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { Currency } from '../enums/payment.enum';
import { NormalizedWebhookEvent } from '../externals/interfaces/normalized-webhook-event.interface';

const ITEM_KEYS = ['amount', 'currency', 'date', 'description', 'id', 'status'];

describe('PaymentListService (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let paymentRepo: Repository<PaymentHistory>;
  let history: PaymentHistoryService;
  let service: PaymentListService;
  let owner: User;
  let stranger: User;
  let plan: SubscriptionPlan;

  const record = async (
    user: User,
    type: PaymentEventType,
    rawType: string,
    overrides: Partial<NormalizedWebhookEvent> = {},
  ) => {
    const event: NormalizedWebhookEvent = {
      eventId: `evt_${randomUUID()}`,
      type,
      rawType,
      gatewayTransactionId: 'tran_shared',
      isTestMode: true,
      metadata: {},
      raw: { eventType: rawType, object: { id: 'sub_secret' } },
      ...overrides,
    };
    await history.claimPaymentEvent(event, user, plan);
  };

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      host: 'localhost',
      port: 5433,
      username: 'postgres',
      password: 'Jumpshare__1',
      database: 'ats_fit',
      entities: [__dirname + '/../../../database/entities/*.entity.{js,ts}'],
      synchronize: false,
      logging: false,
    });
    await dataSource.initialize();
    paymentRepo = dataSource.getRepository(PaymentHistory);
    history = new PaymentHistoryService(paymentRepo);
    service = new PaymentListService(paymentRepo);
    const users = dataSource.getRepository(User);
    owner = await users.save({
      full_name: 'Payments Owner',
      email: `payments-owner-${randomUUID()}@example.com`,
      password: 'not-a-real-hash',
    });
    stranger = await users.save({
      full_name: 'Payments Stranger',
      email: `payments-stranger-${randomUUID()}@example.com`,
      password: 'not-a-real-hash',
    });
    plan = await dataSource.getRepository(SubscriptionPlan).save({
      plan_name: 'Pro Monthly',
      description: 'Created by payment-list.service.spec.ts',
      price: 12,
      currency: 'USD',
      billing_cycle: BillingCycle.MONTHLY,
      payment_gateway_product_id: `prod_test_${randomUUID()}`,
    });

    const { ACTIVATED, RENEWED, FAILED, CANCELLED, REFUNDED } = {
      ACTIVATED: PaymentEventType.SUBSCRIPTION_ACTIVATED,
      RENEWED: PaymentEventType.SUBSCRIPTION_RENEWED,
      FAILED: PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED,
      CANCELLED: PaymentEventType.SUBSCRIPTION_CANCELLED,
      REFUNDED: PaymentEventType.PAYMENT_REFUNDED,
    };
    const at = (day: number) => new Date(Date.UTC(2026, 11, day));
    await record(owner, ACTIVATED, 'checkout.completed', { occurredAt: at(1) });
    await record(owner, RENEWED, 'subscription.paid', {
      amountCents: 960,
      currency: Currency.USD,
      occurredAt: at(1),
    });
    await record(owner, CANCELLED, 'subscription.canceled', {
      occurredAt: at(5),
    });
    await record(owner, REFUNDED, 'refund.created', {
      amountCents: 960,
      currency: Currency.USD,
      occurredAt: at(4),
    });
    // Delivered last, but Creem created it before the refund.
    await record(owner, FAILED, 'subscription.past_due', {
      occurredAt: at(3),
    });
    await record(stranger, RENEWED, 'subscription.paid');
  });

  afterAll(async () => {
    await paymentRepo.delete({ user_id: owner.id });
    await paymentRepo.delete({ user_id: stranger.id });
    await dataSource.getRepository(SubscriptionPlan).delete({ id: plan.id });
    await dataSource.getRepository(User).delete([owner.id, stranger.id]);
    await dataSource.destroy();
  });

  it('lists only charges, failures and refunds, newest event first, refund as its own row', async () => {
    const { items } = await service.getPaymentList(owner.id);

    expect(items.map((item) => item.date.toISOString().slice(0, 10))).toEqual([
      '2026-12-04',
      '2026-12-03',
      '2026-12-01',
    ]);
    expect(items.map((item) => [item.status, item.description])).toEqual([
      ['refunded', 'Refund, Pro monthly'],
      ['failed', 'Pro, monthly'],
      ['paid', 'Pro, monthly'],
    ]);
  });

  it('uses the payload amount when present and the plan price otherwise', async () => {
    const { items } = await service.getPaymentList(owner.id);
    const amountsByStatus = Object.fromEntries(
      items.map((item) => [item.status, item.amount]),
    );

    expect(amountsByStatus).toEqual({ paid: 9.6, refunded: 9.6, failed: 12 });
  });

  it('returns only the documented keys: no raw JSON, no gateway ids', async () => {
    const { items } = await service.getPaymentList(owner.id);

    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(ITEM_KEYS);
    }
    expect(JSON.stringify(items)).not.toMatch(/tran_|sub_secret|evt_/);
  });

  it("never returns another user's payments", async () => {
    const { items: strangerItems } = await service.getPaymentList(stranger.id);
    const { items: ownerItems } = await service.getPaymentList(owner.id);

    expect(strangerItems).toHaveLength(1);
    const ownerIds = new Set(ownerItems.map((item) => item.id));
    expect(ownerIds.has(strangerItems[0].id)).toBe(false);
  });
});

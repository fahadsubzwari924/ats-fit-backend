/**
 * S2 / Q17 / Q18 webhook handling against a REAL local Postgres (same
 * harness as `subscription.service.spec.ts`): failed renewal keeps Pro,
 * recovery, Creem giving up, disputes, and out-of-order deliveries.
 */
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { SubscriptionService } from '../services/subscription.service';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { User } from '../../../database/entities/user.entity';
import { PaymentEventType } from '../enums/payment-event-type.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { Currency } from '../enums/payment.enum';
import { NormalizedWebhookEvent } from '../externals/interfaces/normalized-webhook-event.interface';
import { ConfigService } from '@nestjs/config';
import { IEmailService } from '../../../shared/interfaces/email.interface';
import { UserService } from '../../user/user.service';
import { PaymentService } from '../../../shared/services/payment.service';

const T0 = new Date('2026-12-01T00:00:00.000Z');
const later = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

describe('SubscriptionService payment issues (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let repo: Repository<UserSubscription>;
  let service: SubscriptionService;
  let user: User;
  let plan: SubscriptionPlan;
  let userService: {
    upgradeToPremium: jest.Mock;
    downgradeToFreemium: jest.Mock;
  };
  let emailService: { sendEmail: jest.Mock };

  const givenSubscription = (overrides: Partial<UserSubscription> = {}) =>
    repo.save(
      repo.create({
        payment_gateway_subscription_id: `test-sub-${randomUUID()}`,
        subscription_plan_id: plan.id,
        user_id: user.id,
        status: SubscriptionStatus.ACTIVE,
        amount: 12,
        currency: 'USD',
        starts_at: new Date('2026-11-12T00:00:00.000Z'),
        ends_at: new Date('2026-12-12T00:00:00.000Z'),
        is_active: true,
        is_cancelled: false,
        ...overrides,
      }),
    );

  const eventFor = (
    subscription: UserSubscription,
    type: PaymentEventType,
    overrides: Partial<NormalizedWebhookEvent> = {},
  ): NormalizedWebhookEvent => ({
    eventId: `evt_${randomUUID()}`,
    type,
    rawType: type,
    gatewaySubscriptionId: subscription.payment_gateway_subscription_id,
    isTestMode: true,
    metadata: {},
    raw: {},
    occurredAt: later(1),
    ...overrides,
  });

  const reload = (subscription: UserSubscription) =>
    repo.findOneByOrFail({ id: subscription.id });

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
    repo = dataSource.getRepository(UserSubscription);
    user = await dataSource.getRepository(User).save({
      full_name: 'Payment Issues Test User',
      email: `payment-issues-${randomUUID()}@example.com`,
      password: 'not-a-real-hash',
    });
    plan = await dataSource.getRepository(SubscriptionPlan).save({
      plan_name: 'Payment Issues Test Plan',
      description: 'Created by subscription-payment-issues.spec.ts',
      price: 12,
      currency: 'USD',
      payment_gateway_product_id: `prod_test_${randomUUID()}`,
    });
  });

  afterAll(async () => {
    await repo.delete({ user_id: user.id });
    await dataSource.getRepository(SubscriptionPlan).delete({ id: plan.id });
    await dataSource.getRepository(User).delete({ id: user.id });
    await dataSource.destroy();
  });

  beforeEach(() => {
    userService = {
      upgradeToPremium: jest.fn().mockResolvedValue(undefined),
      downgradeToFreemium: jest.fn().mockResolvedValue(undefined),
    };
    emailService = { sendEmail: jest.fn().mockResolvedValue(undefined) };
    service = new SubscriptionService(
      repo,
      { get: jest.fn() } as unknown as ConfigService,
      emailService as unknown as IEmailService,
      userService as unknown as UserService,
      { cancelSubscription: jest.fn() } as unknown as PaymentService,
    );
  });

  it('failed renewal: past_due, Pro kept, email sent, pastDueSince recorded', async () => {
    const sub = await givenSubscription();

    await service.handleFailedPayment(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED),
      user,
      plan,
    );

    const row = await reload(sub);
    expect(row.status).toBe(SubscriptionStatus.PAST_DUE);
    expect(row.is_active).toBe(true);
    expect(row.metadata.pastDueSince).toBe(later(1).toISOString());
    expect(userService.downgradeToFreemium).not.toHaveBeenCalled();
    expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('a later successful payment clears past_due back to active with the charged amount', async () => {
    const sub = await givenSubscription({
      status: SubscriptionStatus.PAST_DUE,
      metadata: { pastDueSince: later(1).toISOString() },
    });

    await service.processPaymentGatewayEvent(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_RENEWED, {
        occurredAt: later(60),
        periodStart: new Date('2026-12-12T00:00:00.000Z'),
        periodEnd: new Date('2027-01-12T00:00:00.000Z'),
        amountCents: 960,
        currency: Currency.USD,
      }),
    );

    const row = await reload(sub);
    expect(row.status).toBe(SubscriptionStatus.ACTIVE);
    expect(row.is_active).toBe(true);
    expect(row.metadata.pastDueSince).toBeUndefined();
    expect(Number(row.amount)).toBe(9.6);
  });

  it('subscription.unpaid (Creem gave up): Pro ends', async () => {
    const sub = await givenSubscription({
      status: SubscriptionStatus.PAST_DUE,
    });

    await service.handleSubscriptionDeactivated(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_UNPAID),
      user,
    );

    const row = await reload(sub);
    expect(row.status).toBe(SubscriptionStatus.EXPIRED);
    expect(row.is_active).toBe(false);
    expect(userService.downgradeToFreemium).toHaveBeenCalledWith(user.id);
  });

  it('dispute: Pro ends at once and the row is marked disputed', async () => {
    const sub = await givenSubscription();

    await service.handlePaymentDisputed(
      eventFor(sub, PaymentEventType.PAYMENT_DISPUTED),
      user,
    );

    const row = await reload(sub);
    expect(row.status).toBe(SubscriptionStatus.CANCELLED);
    expect(row.is_active).toBe(false);
    expect(row.is_cancelled).toBe(true);
    expect(row.metadata.disputedAt).toEqual(expect.any(String));
    expect(userService.downgradeToFreemium).toHaveBeenCalledWith(user.id);
  });

  it('out of order: a failed payment after expiry leaves the row expired, no email', async () => {
    const sub = await givenSubscription({
      status: SubscriptionStatus.EXPIRED,
      is_active: false,
    });

    await service.handleFailedPayment(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED),
      user,
      plan,
    );

    expect((await reload(sub)).status).toBe(SubscriptionStatus.EXPIRED);
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('out of order: an older failure after a newer payment does not flip active to past_due', async () => {
    const sub = await givenSubscription({
      metadata: { lastWebhookEventAt: later(60).toISOString() },
    });

    await service.handleFailedPayment(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED, {
        occurredAt: later(1),
      }),
      user,
      plan,
    );

    expect((await reload(sub)).status).toBe(SubscriptionStatus.ACTIVE);
  });

  it('out of order: an older unpaid after a newer payment does not end Pro', async () => {
    const sub = await givenSubscription({
      metadata: { lastWebhookEventAt: later(60).toISOString() },
    });

    await service.handleSubscriptionDeactivated(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_UNPAID, {
        occurredAt: later(1),
      }),
      user,
    );

    expect((await reload(sub)).is_active).toBe(true);
    expect(userService.downgradeToFreemium).not.toHaveBeenCalled();
  });

  it('a renewal after a dispute never reopens the row', async () => {
    const sub = await givenSubscription();
    await service.handlePaymentDisputed(
      eventFor(sub, PaymentEventType.PAYMENT_DISPUTED),
      user,
    );

    await service.processPaymentGatewayEvent(
      eventFor(sub, PaymentEventType.SUBSCRIPTION_RENEWED, {
        occurredAt: later(120),
        periodStart: new Date('2027-01-12T00:00:00.000Z'),
      }),
    );

    const row = await reload(sub);
    expect(row.status).toBe(SubscriptionStatus.CANCELLED);
    expect(row.is_active).toBe(false);
  });

  it('a repeated failure keeps the first pastDueSince', async () => {
    const sub = await givenSubscription();
    const failed = PaymentEventType.SUBSCRIPTION_PAYMENT_FAILED;
    await service.handleFailedPayment(eventFor(sub, failed), user, plan);
    await service.handleFailedPayment(
      eventFor(sub, failed, { occurredAt: later(30) }),
      user,
      plan,
    );

    const row = await reload(sub);
    expect(row.metadata.pastDueSince).toBe(later(1).toISOString());
    expect(row.metadata.lastWebhookEventAt).toBe(later(30).toISOString());
  });
});

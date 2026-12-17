/**
 * CustomerPortalService's customer-id lookup against a REAL local Postgres
 * (same harness as `payment-list.service.spec.ts`). PaymentService is
 * mocked: this suite is about which row's Creem customer id is used.
 */
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { User } from '../../../database/entities/user.entity';
import { PaymentService } from '../../../shared/services/payment.service';
import { ConflictException } from '../../../shared/exceptions/custom-http-exceptions';
import { CustomerPortalService } from '../services/customer-portal.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

describe('CustomerPortalService customer lookup (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let subscriptions: Repository<UserSubscription>;
  let createCustomerPortal: jest.Mock;
  let service: CustomerPortalService;
  let plan: SubscriptionPlan;
  const userIds: string[] = [];

  const newUser = async (): Promise<User> => {
    const user = await dataSource.getRepository(User).save({
      full_name: 'Portal User',
      email: `portal-${randomUUID()}@example.com`,
      password: 'not-a-real-hash',
    });
    userIds.push(user.id);
    return user;
  };

  const addSubscription = (
    user: User,
    createdOn: string,
    overrides: Partial<UserSubscription>,
  ) =>
    subscriptions.save(
      subscriptions.create({
        payment_gateway_subscription_id: `sub_${randomUUID()}`,
        subscription_plan_id: plan.id,
        user_id: user.id,
        status: SubscriptionStatus.EXPIRED,
        amount: 12,
        currency: 'USD',
        ends_at: new Date('2026-12-01T00:00:00Z'),
        is_active: false,
        is_cancelled: true,
        created_at: new Date(createdOn),
        ...overrides,
      }),
    );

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
    subscriptions = dataSource.getRepository(UserSubscription);
    plan = await dataSource.getRepository(SubscriptionPlan).save({
      plan_name: 'Pro Monthly',
      description: 'Created by customer-portal.query.spec.ts',
      price: 12,
      currency: 'USD',
      billing_cycle: BillingCycle.MONTHLY,
      payment_gateway_product_id: `prod_test_${randomUUID()}`,
    });
  });

  beforeEach(() => {
    createCustomerPortal = jest
      .fn()
      .mockResolvedValue({ portalUrl: 'https://portal.test/link' });
    service = new CustomerPortalService(subscriptions, {
      createCustomerPortal,
    } as unknown as PaymentService);
  });

  afterAll(async () => {
    for (const userId of userIds) {
      await subscriptions.delete({ user_id: userId });
    }
    await dataSource.getRepository(User).delete(userIds);
    await dataSource.getRepository(SubscriptionPlan).delete({ id: plan.id });
    await dataSource.destroy();
  });

  it("uses the newest row's customer id, whatever its status", async () => {
    const user = await newUser();
    await addSubscription(user, '2026-10-01', {
      payment_gateway_customer_id: 'cust_old',
    });
    await addSubscription(user, '2026-11-01', {
      status: SubscriptionStatus.CANCELLED,
      payment_gateway_customer_id: 'cust_newest',
    });

    await expect(service.createPortalLink(user.id)).resolves.toEqual({
      url: 'https://portal.test/link',
    });
    expect(createCustomerPortal).toHaveBeenCalledWith({
      customerId: 'cust_newest',
    });
  });

  it('skips newer rows with no Creem customer id (old LemonSqueezy rows)', async () => {
    const user = await newUser();
    await addSubscription(user, '2026-10-01', {
      payment_gateway_customer_id: 'cust_creem',
    });
    await addSubscription(user, '2026-11-01', {
      payment_gateway_customer_id: null,
    });
    await addSubscription(user, '2026-12-01', {
      payment_gateway_customer_id: '',
    });

    await service.createPortalLink(user.id);

    expect(createCustomerPortal).toHaveBeenCalledWith({
      customerId: 'cust_creem',
    });
  });

  it("never uses another user's customer id", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    await addSubscription(stranger, '2026-11-01', {
      payment_gateway_customer_id: 'cust_stranger',
    });

    await expect(service.createPortalLink(owner.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(createCustomerPortal).not.toHaveBeenCalled();
  });

  it('only rows without a customer id → 409 NO_PAYMENT_ACCOUNT', async () => {
    const user = await newUser();
    await addSubscription(user, '2026-11-01', {
      payment_gateway_customer_id: null,
    });

    await expect(service.createPortalLink(user.id)).rejects.toMatchObject({
      response: { errorCode: 'ERR_NO_PAYMENT_ACCOUNT' },
    });
  });
});

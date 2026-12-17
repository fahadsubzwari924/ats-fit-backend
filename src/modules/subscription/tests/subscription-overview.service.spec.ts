import { Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { User, UserPlan } from '../../../database/entities/user.entity';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { UserService } from '../../user/user.service';
import { SubscriptionOverviewService } from '../services/subscription-overview.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import {
  ChargeOutcome,
  SubscriptionOverviewStatus,
} from '../enums/subscription-overview.enum';

const now = new Date('2026-12-17T12:00:00Z');
const betaUntil = new Date('2027-01-31T00:00:00Z');

const EXPECTED_KEYS = [
  'amount',
  'betaEndedOn',
  'betaEndsOn',
  'billingCycle',
  'canStartAgainOn',
  'canStartCheckout',
  'currency',
  'currentPeriodEnd',
  'endsOn',
  'lastPayment',
  'nextChargeAmount',
  'paymentFailed',
  'planSource',
  'renewsOn',
  'startedAt',
  'status',
];

function activeRow(userId: string): UserSubscription {
  return Object.assign(new UserSubscription(), {
    id: 'sub-1',
    payment_gateway_subscription_id: 'sub_creem_secret',
    payment_gateway_customer_id: 'cust_creem_secret',
    status: SubscriptionStatus.ACTIVE,
    amount: '12.00',
    currency: 'USD',
    starts_at: new Date('2026-12-10T09:00:00Z'),
    ends_at: new Date('2027-01-10T09:00:00Z'),
    is_active: true,
    is_cancelled: false,
    user_id: userId,
    metadata: { gatewayEventId: 'evt_secret' },
    created_at: new Date('2026-12-10T09:00:30Z'),
    updated_at: new Date('2026-12-10T09:00:30Z'),
  });
}

describe('SubscriptionOverviewService', () => {
  let subscriptionRepo: { find: jest.Mock };
  let queryBuilder: Record<string, jest.Mock>;
  let userService: { getUserById: jest.Mock };
  let service: SubscriptionOverviewService;

  function givenUser(user: Partial<User>) {
    userService.getUserById.mockResolvedValue({
      id: 'user-1',
      plan: UserPlan.FREEMIUM,
      is_beta_user: false,
      beta_access_until: null,
      ...user,
    });
  }

  beforeEach(() => {
    subscriptionRepo = { find: jest.fn().mockResolvedValue([]) };
    queryBuilder = {};
    for (const step of [
      'select',
      'addSelect',
      'where',
      'andWhere',
      'orderBy',
      'addOrderBy',
    ]) {
      queryBuilder[step] = jest.fn().mockReturnValue(queryBuilder);
    }
    queryBuilder.getOne = jest.fn().mockResolvedValue(null);
    const paymentRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    userService = { getUserById: jest.fn() };
    service = new SubscriptionOverviewService(
      subscriptionRepo as unknown as Repository<UserSubscription>,
      paymentRepo as unknown as Repository<PaymentHistory>,
      userService as unknown as UserService,
    );
  });

  it('only ever reads the signed-in user’s rows', async () => {
    givenUser({ id: 'user-1' });

    await service.getOverview('user-1', now);

    expect(userService.getUserById).toHaveBeenCalledWith('user-1');
    expect(subscriptionRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id: 'user-1' } }),
    );
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'payment.user_id = :userId',
      { userId: 'user-1' },
    );
  });

  it('returns exactly the documented keys and no gateway ids', async () => {
    givenUser({});
    subscriptionRepo.find.mockResolvedValue([activeRow('user-1')]);

    const overview = await service.getOverview('user-1', now);

    expect(Object.keys(overview).sort()).toEqual(EXPECTED_KEYS);
    const body = JSON.stringify(overview);
    expect(body).not.toContain('creem');
    expect(body).not.toContain('secret');
    expect(body).not.toContain('sub-1');
  });

  it('free user with no subscription: none, checkout allowed', async () => {
    givenUser({});

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.NONE,
      planSource: PlanSource.FREE,
      canStartCheckout: true,
      lastPayment: null,
    });
  });

  it('active beta user: none, plan source beta until beta_access_until, checkout allowed', async () => {
    givenUser({ is_beta_user: true, beta_access_until: betaUntil });

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.NONE,
      planSource: PlanSource.BETA,
      betaEndsOn: betaUntil,
      betaEndedOn: null,
      canStartCheckout: true,
    });
  });

  it('beta user who subscribed: the subscription wins', async () => {
    givenUser({ is_beta_user: true, beta_access_until: betaUntil });
    subscriptionRepo.find.mockResolvedValue([activeRow('user-1')]);

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.ACTIVE,
      planSource: PlanSource.SUBSCRIPTION,
      betaEndsOn: null,
      canStartCheckout: false,
    });
  });

  it('beta ended: free, betaEndedOn is the past date', async () => {
    const ended = new Date('2026-12-01T00:00:00Z');
    givenUser({ is_beta_user: true, beta_access_until: ended });

    expect(await service.getOverview('user-1', now)).toMatchObject({
      planSource: PlanSource.FREE,
      betaEndsOn: null,
      betaEndedOn: ended,
    });
  });

  it('maps the latest charge row to lastPayment', async () => {
    givenUser({});
    subscriptionRepo.find.mockResolvedValue([activeRow('user-1')]);
    const paidAt = new Date('2026-12-10T09:00:31Z');
    queryBuilder.getOne.mockResolvedValue({
      created_at: paidAt,
      amount: '12.00',
      event_type: 'subscription.paid',
    });

    expect((await service.getOverview('user-1', now)).lastPayment).toEqual({
      date: paidAt,
      amount: 12,
      status: ChargeOutcome.PAID,
    });
  });

  it('finds charges by the event_type column, not the stored gateway JSON', async () => {
    givenUser({});

    await service.getOverview('user-1', now);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'payment.event_type IN (:...eventTypes)',
      {
        eventTypes: [
          'subscription.paid',
          'subscription.past_due',
          'refund.created',
        ],
      },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'payment.event_type IN (:...eventTypes)',
      { eventTypes: ['subscription.past_due'] },
    );
  });

  it('past_due shows paymentFailed from the latest failed charge row', async () => {
    givenUser({});
    subscriptionRepo.find.mockResolvedValue([
      Object.assign(activeRow('user-1'), {
        status: SubscriptionStatus.PAST_DUE,
      }),
    ]);
    const failedAt = new Date('2026-12-15T09:00:00Z');
    queryBuilder.getOne.mockResolvedValue({
      created_at: failedAt,
      amount: '9.60',
      event_type: 'subscription.past_due',
    });

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.PAST_DUE,
      paymentFailed: { amount: 9.6, date: failedAt },
      lastPayment: { status: ChargeOutcome.FAILED },
    });
  });

  it('premium user with no subscription and no active beta: granted, none, checkout allowed', async () => {
    givenUser({ plan: UserPlan.PREMIUM });

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.NONE,
      planSource: PlanSource.GRANTED,
      billingCycle: null,
      amount: null,
      nextChargeAmount: null,
      canStartCheckout: true,
      canStartAgainOn: null,
    });
  });

  it('overdue scheduled cancel no longer counts as paid access', async () => {
    givenUser({});
    subscriptionRepo.find.mockResolvedValue([
      Object.assign(activeRow('user-1'), {
        status: SubscriptionStatus.SCHEDULED_CANCEL,
        is_cancelled: true,
        ends_at: new Date('2026-12-16T00:00:00Z'),
      }),
    ]);

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      planSource: PlanSource.FREE,
      canStartCheckout: true,
      canStartAgainOn: null,
    });
  });

  it('overdue scheduled cancel + plan premium (downgrade pending): free and expired', async () => {
    givenUser({ plan: UserPlan.PREMIUM });
    subscriptionRepo.find.mockResolvedValue([
      Object.assign(activeRow('user-1'), {
        status: SubscriptionStatus.SCHEDULED_CANCEL,
        is_cancelled: true,
        ends_at: new Date('2026-12-16T00:00:00Z'),
      }),
    ]);

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      planSource: PlanSource.FREE,
      canStartCheckout: true,
    });
  });

  it('expired row + plan premium (downgrade pending): free', async () => {
    givenUser({ plan: UserPlan.PREMIUM });
    subscriptionRepo.find.mockResolvedValue([
      Object.assign(activeRow('user-1'), {
        status: SubscriptionStatus.EXPIRED,
        is_active: false,
        ends_at: new Date('2026-12-01T00:00:00Z'),
      }),
    ]);

    expect(await service.getOverview('user-1', now)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      planSource: PlanSource.FREE,
    });
  });

  it('404s when the user does not exist', async () => {
    userService.getUserById.mockResolvedValue(null);

    await expect(service.getOverview('ghost', now)).rejects.toThrow(
      'User not found',
    );
  });
});

import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionPlan } from '../../../database/entities/subscription-plan.entity';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import {
  ChargeOutcome,
  SubscriptionOverviewStatus,
} from '../enums/subscription-overview.enum';
import {
  buildSubscriptionOverview,
  pickCurrentSubscription,
  resolveCheckoutEligibility,
} from '../utils/subscription-overview.mapper';

const now = new Date('2026-12-17T12:00:00Z');
const periodEnd = new Date('2027-01-10T09:00:00Z');
const createdAt = new Date('2026-12-10T09:00:30Z');
const freePlanSource = {
  planSource: PlanSource.FREE,
  betaEndsOn: null,
  betaEndedOn: null,
};

function subscriptionRow(
  overrides: Partial<UserSubscription> = {},
): UserSubscription {
  return Object.assign(new UserSubscription(), {
    id: 'sub-1',
    payment_gateway_subscription_id: 'sub_creem_1',
    payment_gateway_customer_id: 'cust_creem_1',
    status: SubscriptionStatus.ACTIVE,
    amount: '12.00' as unknown as number,
    currency: 'USD',
    starts_at: new Date('2026-12-10T09:00:00Z'),
    ends_at: periodEnd,
    is_active: true,
    is_cancelled: false,
    cancelled_at: null,
    user_id: 'user-1',
    subscription_plan: Object.assign(new SubscriptionPlan(), {
      billing_cycle: BillingCycle.MONTHLY,
    }),
    created_at: createdAt,
    updated_at: createdAt,
    ...overrides,
  });
}

function overviewOf(row: UserSubscription | null) {
  const rows = row ? [row] : [];
  return buildSubscriptionOverview({
    subscription: pickCurrentSubscription(rows, now),
    eligibility: resolveCheckoutEligibility(rows, now),
    planSource: freePlanSource,
    lastCharge: null,
    lastFailedCharge: null,
    now,
  });
}

describe('subscription overview mapper', () => {
  it('none: no subscription row', () => {
    expect(overviewOf(null)).toMatchObject({
      status: SubscriptionOverviewStatus.NONE,
      billingCycle: null,
      amount: null,
      startedAt: null,
      renewsOn: null,
      endsOn: null,
      nextChargeAmount: null,
      paymentFailed: null,
      canStartCheckout: true,
      canStartAgainOn: null,
    });
  });

  it('active: renews at period end, next charge is the amount, startedAt is the activation row time', () => {
    expect(overviewOf(subscriptionRow())).toMatchObject({
      status: SubscriptionOverviewStatus.ACTIVE,
      billingCycle: BillingCycle.MONTHLY,
      amount: 12,
      currency: 'USD',
      startedAt: createdAt,
      currentPeriodEnd: periodEnd,
      renewsOn: periodEnd,
      endsOn: null,
      nextChargeAmount: 12,
      canStartCheckout: false,
      canStartAgainOn: null,
    });
  });

  it('scheduled_cancel: ends at period end, no next charge, checkout possible again after it ends', () => {
    const row = subscriptionRow({
      status: SubscriptionStatus.SCHEDULED_CANCEL,
      is_cancelled: true,
      cancelled_at: now,
    });
    expect(overviewOf(row)).toMatchObject({
      status: SubscriptionOverviewStatus.SCHEDULED_CANCEL,
      renewsOn: null,
      endsOn: periodEnd,
      nextChargeAmount: null,
      canStartCheckout: false,
      canStartAgainOn: periodEnd,
    });
  });

  it('past_due: shows the failed payment, falling back to the row amount and update time', () => {
    const row = subscriptionRow({ status: SubscriptionStatus.PAST_DUE });
    expect(overviewOf(row)).toMatchObject({
      status: SubscriptionOverviewStatus.PAST_DUE,
      nextChargeAmount: 12,
      paymentFailed: { amount: 12, date: createdAt },
      canStartCheckout: false,
    });
  });

  it('past_due: uses the latest failed charge when there is one', () => {
    const failedAt = new Date('2026-12-16T00:00:00Z');
    const row = subscriptionRow({ status: SubscriptionStatus.PAST_DUE });
    const overview = buildSubscriptionOverview({
      subscription: row,
      eligibility: resolveCheckoutEligibility([row], now),
      planSource: freePlanSource,
      lastCharge: {
        date: failedAt,
        amount: 12,
        outcome: ChargeOutcome.FAILED,
      },
      lastFailedCharge: {
        date: failedAt,
        amount: 12,
        outcome: ChargeOutcome.FAILED,
      },
      now,
    });
    expect(overview.paymentFailed).toEqual({ amount: 12, date: failedAt });
    expect(overview.lastPayment).toEqual({
      date: failedAt,
      amount: 12,
      status: ChargeOutcome.FAILED,
    });
  });

  it('expired: ended at period end, checkout allowed', () => {
    const endedAt = new Date('2026-12-01T00:00:00Z');
    const row = subscriptionRow({
      status: SubscriptionStatus.EXPIRED,
      is_active: false,
      ends_at: endedAt,
    });
    expect(overviewOf(row)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      renewsOn: null,
      endsOn: endedAt,
      nextChargeAmount: null,
      paymentFailed: null,
      canStartCheckout: true,
    });
  });

  it('cancelled immediately: shows as expired, ended when it was cancelled', () => {
    const cancelledAt = new Date('2026-12-12T00:00:00Z');
    const row = subscriptionRow({
      status: SubscriptionStatus.CANCELLED,
      is_active: false,
      is_cancelled: true,
      cancelled_at: cancelledAt,
    });
    expect(overviewOf(row)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      endsOn: cancelledAt,
      canStartCheckout: true,
    });
  });

  it('paused: shows as expired', () => {
    const row = subscriptionRow({
      status: SubscriptionStatus.PAUSED,
      is_active: false,
    });
    expect(overviewOf(row).status).toBe(SubscriptionOverviewStatus.EXPIRED);
  });

  it('prefers an older paid subscription over a newer expired one', () => {
    const paid = subscriptionRow({ id: 'paid' });
    const newerExpired = subscriptionRow({
      id: 'expired',
      status: SubscriptionStatus.EXPIRED,
      is_active: false,
    });
    expect(pickCurrentSubscription([newerExpired, paid], now)?.id).toBe('paid');
  });

  it('a scheduled cancel that has already passed its end no longer blocks checkout', () => {
    const row = subscriptionRow({
      status: SubscriptionStatus.SCHEDULED_CANCEL,
      is_cancelled: true,
      ends_at: new Date('2026-12-01T00:00:00Z'),
    });
    expect(resolveCheckoutEligibility([row], now)).toEqual({
      canStartCheckout: true,
      canStartAgainOn: null,
    });
  });

  it('overdue scheduled cancel (expired webhook not yet in): expired, ended at ends_at, checkout allowed', () => {
    const endedAt = new Date('2026-12-15T00:00:00Z');
    const row = subscriptionRow({
      status: SubscriptionStatus.SCHEDULED_CANCEL,
      is_active: true,
      is_cancelled: true,
      ends_at: endedAt,
    });
    expect(overviewOf(row)).toMatchObject({
      status: SubscriptionOverviewStatus.EXPIRED,
      renewsOn: null,
      endsOn: endedAt,
      nextChargeAmount: null,
      canStartCheckout: true,
      canStartAgainOn: null,
    });
  });

  it('an overdue scheduled cancel does not outrank a newer expired row as the current one', () => {
    const overdue = subscriptionRow({
      id: 'overdue',
      status: SubscriptionStatus.SCHEDULED_CANCEL,
      is_cancelled: true,
      ends_at: new Date('2026-12-15T00:00:00Z'),
    });
    const newer = subscriptionRow({
      id: 'newer',
      status: SubscriptionStatus.EXPIRED,
      is_active: false,
    });
    expect(pickCurrentSubscription([newer, overdue], now)?.id).toBe('newer');
  });

  it('a past_due row past its ends_at is left as past_due', () => {
    const row = subscriptionRow({
      status: SubscriptionStatus.PAST_DUE,
      ends_at: new Date('2026-12-15T00:00:00Z'),
    });
    expect(overviewOf(row).status).toBe(SubscriptionOverviewStatus.PAST_DUE);
  });
});

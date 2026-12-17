/**
 * S4: `POST /subscriptions/checkout` refuses while Pro is still paid for.
 * One test per subscription status, through the controller (services mocked,
 * no Creem calls).
 */
import { ConfigService } from '@nestjs/config';
import { SubscriptionController } from '../controllers/subscription.controller';
import { PaymentService } from '../../../shared/services/payment.service';
import { SubscriptionService } from '../services/subscription.service';
import { PaymentHistoryService } from '../services/payment-history.service';
import { SubscriptionPlanService } from '../services/subscription-plan.service';
import { UserService } from '../../user/user.service';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { ERROR_CODES_WITH_CLIENT_DETAILS } from '../../../shared/constants/client-error-details.constants';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { CustomHttpException } from '../../../shared/exceptions/custom-http-exceptions';

const userId = '11111111-1111-4111-8111-111111111111';
const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
const past = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

function row(
  status: SubscriptionStatus,
  overrides: Partial<UserSubscription> = {},
): UserSubscription {
  const flags: Record<SubscriptionStatus, Partial<UserSubscription>> = {
    [SubscriptionStatus.ACTIVE]: { is_active: true, is_cancelled: false },
    [SubscriptionStatus.PAST_DUE]: { is_active: true, is_cancelled: false },
    [SubscriptionStatus.SCHEDULED_CANCEL]: {
      is_active: true,
      is_cancelled: true,
    },
    [SubscriptionStatus.CANCELLED]: { is_active: false, is_cancelled: true },
    [SubscriptionStatus.EXPIRED]: { is_active: false, is_cancelled: true },
    [SubscriptionStatus.PAUSED]: { is_active: false, is_cancelled: false },
  };
  return Object.assign(new UserSubscription(), {
    id: `sub-${status}`,
    user_id: userId,
    status,
    ends_at: future,
    ...flags[status],
    ...overrides,
  });
}

describe('SubscriptionController.createCheckoutSession (S4 guard)', () => {
  let controller: SubscriptionController;
  let findByUserId: jest.Mock;
  let createCheckout: jest.Mock;
  const request = { userContext: { userId } } as RequestWithUserContext;
  const dto = { plan_id: 'plan-1' };

  beforeEach(() => {
    findByUserId = jest.fn().mockResolvedValue([]);
    createCheckout = jest
      .fn()
      .mockResolvedValue({ checkoutUrl: 'https://checkout.test/x' });
    controller = new SubscriptionController(
      { createCheckout } as unknown as PaymentService,
      { findByUserId } as unknown as SubscriptionService,
      {} as PaymentHistoryService,
      {
        findById: jest.fn().mockResolvedValue({
          id: 'plan-1',
          is_active: true,
          billing_cycle: 'yearly',
          payment_gateway_product_id: 'prod_1',
        }),
      } as unknown as SubscriptionPlanService,
      { getUserById: jest.fn() } as unknown as UserService,
      { get: jest.fn() } as unknown as ConfigService,
    );
  });

  async function checkoutError(rows: UserSubscription[]) {
    findByUserId.mockResolvedValue(rows);
    const error = await controller
      .createCheckoutSession(dto, request)
      .catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(CustomHttpException);
    expect(createCheckout).not.toHaveBeenCalled();
    const httpError = error as CustomHttpException;
    return {
      status: httpError.getStatus(),
      body: httpError.getResponse() as {
        errorCode: string;
        details?: { endsOn: Date | null };
      },
    };
  }

  it('active, uncancelled Pro → 400 ACTIVE_SUBSCRIPTION_EXISTS (unchanged)', async () => {
    const { status, body } = await checkoutError([
      row(SubscriptionStatus.ACTIVE),
    ]);
    expect(status).toBe(400);
    expect(body.errorCode).toBe(ERROR_CODES.ACTIVE_SUBSCRIPTION_EXISTS);
  });

  it('scheduled_cancel before ends_at → 409 PRO_STILL_ACTIVE with endsOn', async () => {
    const { status, body } = await checkoutError([
      row(SubscriptionStatus.SCHEDULED_CANCEL),
    ]);
    expect(status).toBe(409);
    expect(body.errorCode).toBe(ERROR_CODES.PRO_STILL_ACTIVE);
    expect(body.details).toEqual({ endsOn: future });
  });

  it('past_due (Pro kept during retries) → 409 PRO_STILL_ACTIVE, endsOn null', async () => {
    const { status, body } = await checkoutError([
      row(SubscriptionStatus.PAST_DUE),
    ]);
    expect(status).toBe(409);
    expect(body.errorCode).toBe(ERROR_CODES.PRO_STILL_ACTIVE);
    expect(body.details).toEqual({ endsOn: null });
  });

  it('past_due past its ends_at still refuses (Pro kept until Creem gives up)', async () => {
    const { status } = await checkoutError([
      row(SubscriptionStatus.PAST_DUE, { ends_at: past }),
    ]);
    expect(status).toBe(409);
  });

  it('PRO_STILL_ACTIVE details reach the client (allow-listed)', () => {
    expect(
      ERROR_CODES_WITH_CLIENT_DETAILS.has(ERROR_CODES.PRO_STILL_ACTIVE),
    ).toBe(true);
  });

  it.each([
    ['no subscription', []],
    [
      'scheduled_cancel after ends_at',
      [row(SubscriptionStatus.SCHEDULED_CANCEL, { ends_at: past })],
    ],
    ['expired', [row(SubscriptionStatus.EXPIRED, { ends_at: past })]],
    ['cancelled', [row(SubscriptionStatus.CANCELLED)]],
    [
      'unpaid (stored as expired, Pro ended)',
      [row(SubscriptionStatus.EXPIRED)],
    ],
  ])('%s → checkout allowed', async (_label, rows) => {
    findByUserId.mockResolvedValue(rows);
    await expect(
      controller.createCheckoutSession(dto, request),
    ).resolves.toEqual({ checkoutUrl: 'https://checkout.test/x' });
    expect(createCheckout).toHaveBeenCalledTimes(1);
  });
});

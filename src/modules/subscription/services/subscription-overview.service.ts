import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { resolvePlanSource } from '../../../shared/utils/plan-source.util';
import { UserService } from '../../user/user.service';
import {
  FAILED_CHARGE_EVENT_TYPES,
  PAYMENT_LIST_EVENT_TYPES,
  PAYMENT_LIST_OUTCOME_BY_EVENT,
} from '../constants/payment-list.constants';
import { PAYMENT_DATE_SQL } from '../constants/payment-date.constants';
import {
  ChargeRecord,
  SubscriptionOverview,
} from '../interfaces/subscription-overview.interface';
import { hasPaidAccess } from '../../../shared/utils/subscription-access.util';
import {
  buildSubscriptionOverview,
  pickCurrentSubscription,
  resolveCheckoutEligibility,
} from '../utils/subscription-overview.mapper';

/** Builds `GET /subscriptions/me` for the signed-in user only. */
@Injectable()
export class SubscriptionOverviewService {
  constructor(
    @InjectRepository(UserSubscription)
    private readonly userSubscriptionRepository: Repository<UserSubscription>,
    @InjectRepository(PaymentHistory)
    private readonly paymentHistoryRepository: Repository<PaymentHistory>,
    private readonly userService: UserService,
  ) {}

  async getOverview(
    userId: string,
    now: Date = new Date(),
  ): Promise<SubscriptionOverview> {
    const user = await this.userService.getUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    const [subscriptions, lastCharge, lastFailedCharge] = await Promise.all([
      this.userSubscriptionRepository.find({
        where: { user_id: userId },
        relations: ['subscription_plan'],
        order: { created_at: 'DESC' },
      }),
      this.findLatestCharge(userId, PAYMENT_LIST_EVENT_TYPES),
      this.findLatestCharge(userId, FAILED_CHARGE_EVENT_TYPES),
    ]);

    return buildSubscriptionOverview({
      subscription: pickCurrentSubscription(subscriptions, now),
      eligibility: resolveCheckoutEligibility(subscriptions, now),
      planSource: resolvePlanSource(
        user,
        {
          hasPaidSubscription: subscriptions.some((subscription) =>
            hasPaidAccess(subscription, now),
          ),
          hasAnySubscription: subscriptions.length > 0,
        },
        now,
      ),
      lastCharge,
      lastFailedCharge,
      now,
    });
  }

  /**
   * Latest row of the given `event_type`s (S5 column). The outcome comes
   * from the event kind, like the payments list: a charge, a failed charge
   * or a refund.
   */
  private async findLatestCharge(
    userId: string,
    eventTypes: readonly string[],
  ): Promise<ChargeRecord | null> {
    const payment = await this.paymentHistoryRepository
      .createQueryBuilder('payment')
      .select([
        'payment.id',
        'payment.created_at',
        'payment.amount',
        'payment.event_type',
        'payment.event_occurred_at',
      ])
      .where('payment.user_id = :userId', { userId })
      .andWhere('payment.event_type IN (:...eventTypes)', {
        eventTypes: [...eventTypes],
      })
      .orderBy(PAYMENT_DATE_SQL, 'DESC')
      .addOrderBy('payment.id', 'DESC')
      .getOne();

    const outcome =
      payment?.event_type &&
      PAYMENT_LIST_OUTCOME_BY_EVENT.get(payment.event_type);
    if (!outcome) return null;

    return {
      date: payment.event_occurred_at ?? payment.created_at,
      amount: Number(payment.amount),
      outcome,
    };
  }
}

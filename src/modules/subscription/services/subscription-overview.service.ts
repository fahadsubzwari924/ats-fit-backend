import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { resolvePlanSource } from '../../../shared/utils/plan-source.util';
import { UserService } from '../../user/user.service';
import { CreemEventType } from '../externals/enums/creem-events.enum';
import { PaymentStatus } from '../enums/payment.enum';
import { ChargeOutcome } from '../enums/subscription-overview.enum';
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

/**
 * payment_history has no event-type column yet (S5), and cancel/update
 * events are stored as SUCCESS too, so a charge is recognised by the raw
 * Creem `eventType` kept in the stored payload.
 */
const CHARGE_EVENT_TYPES: readonly string[] = [
  CreemEventType.CHECKOUT_COMPLETED,
  CreemEventType.SUBSCRIPTION_ACTIVE,
  CreemEventType.SUBSCRIPTION_PAID,
  CreemEventType.SUBSCRIPTION_PAST_DUE,
  CreemEventType.REFUND_CREATED,
];
const FAILED_CHARGE_EVENT_TYPES: readonly string[] = [
  CreemEventType.SUBSCRIPTION_PAST_DUE,
];

const OUTCOME_BY_PAYMENT_STATUS: Partial<Record<PaymentStatus, ChargeOutcome>> =
  {
    [PaymentStatus.SUCCESS]: ChargeOutcome.PAID,
    [PaymentStatus.FAILED]: ChargeOutcome.FAILED,
    [PaymentStatus.REFUNDED]: ChargeOutcome.REFUNDED,
  };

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
      this.findLatestCharge(userId, CHARGE_EVENT_TYPES),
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

  private async findLatestCharge(
    userId: string,
    eventTypes: readonly string[],
  ): Promise<ChargeRecord | null> {
    const payment = await this.paymentHistoryRepository
      .createQueryBuilder('payment')
      .select(['payment.id', 'payment.created_at', 'payment.amount'])
      .addSelect('payment.status')
      .where('payment.user_id = :userId', { userId })
      .andWhere(
        "payment.payment_gateway_response ->> 'eventType' IN (:...eventTypes)",
        { eventTypes: [...eventTypes] },
      )
      .orderBy('payment.created_at', 'DESC')
      .getOne();

    const outcome = payment && OUTCOME_BY_PAYMENT_STATUS[payment.status];
    if (!outcome) return null;

    return {
      date: payment.created_at,
      amount: Number(payment.amount),
      outcome,
    };
  }
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentHistory } from '../../../database/entities/payment-history.entity';
import { PAYMENT_LIST_EVENT_TYPES } from '../constants/payment-list.constants';
import { PAYMENT_DATE_SQL } from '../constants/payment-date.constants';
import { PaymentList } from '../interfaces/payment-list.interface';
import { toPaymentListItem } from '../utils/payment-list.mapper';

/**
 * `GET /subscriptions/payment-history` (S5): the signed-in user's charges,
 * failed charges and refunds, newest first by when they happened. Reads only the columns the list
 * shows, so the stored gateway payload never leaves the database.
 */
@Injectable()
export class PaymentListService {
  constructor(
    @InjectRepository(PaymentHistory)
    private readonly paymentHistoryRepository: Repository<PaymentHistory>,
  ) {}

  async getPaymentList(userId: string): Promise<PaymentList> {
    const rows = await this.paymentHistoryRepository
      .createQueryBuilder('payment')
      .leftJoin('payment.subscription_plan', 'plan')
      .select([
        'payment.id',
        'payment.created_at',
        'payment.amount',
        'payment.currency',
        'payment.event_type',
        'payment.event_occurred_at',
        'plan.id',
        'plan.billing_cycle',
      ])
      .where('payment.user_id = :userId', { userId })
      .andWhere('payment.event_type IN (:...eventTypes)', {
        eventTypes: [...PAYMENT_LIST_EVENT_TYPES],
      })
      .orderBy(PAYMENT_DATE_SQL, 'DESC')
      .addOrderBy('payment.id', 'DESC')
      .getMany();

    return {
      items: rows.map(toPaymentListItem).filter((item) => item !== null),
    };
  }
}

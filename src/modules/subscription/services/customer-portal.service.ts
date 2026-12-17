import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, IsNull, Not, Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PaymentService } from '../../../shared/services/payment.service';
import { ConflictException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { MESSAGES } from '../../../shared/constants/messages';
import { CustomerPortalLink } from '../interfaces/customer-portal.interface';

/**
 * "Manage payment and receipts" (TODO 7 / S7): a Creem billing link for the
 * signed-in user. The customer id always comes from the user's own rows,
 * never from the request.
 */
@Injectable()
export class CustomerPortalService {
  constructor(
    @InjectRepository(UserSubscription)
    private readonly userSubscriptionRepository: Repository<UserSubscription>,
    private readonly paymentService: PaymentService,
  ) {}

  async createPortalLink(userId: string): Promise<CustomerPortalLink> {
    const customerId = await this.findPaymentCustomerId(userId);
    if (!customerId) {
      throw new ConflictException(
        MESSAGES.NO_PAYMENT_ACCOUNT,
        ERROR_CODES.NO_PAYMENT_ACCOUNT,
      );
    }

    const portal = await this.paymentService.createCustomerPortal({
      customerId,
    });
    return { url: portal.portalUrl };
  }

  /**
   * The newest subscription that has a Creem customer id, in any status: a
   * cancelled or former payer still needs receipts. Rows without one (old
   * LemonSqueezy rows) and users who never paid have no payment account.
   */
  private async findPaymentCustomerId(userId: string): Promise<string | null> {
    const subscription = await this.userSubscriptionRepository.findOne({
      select: { id: true, payment_gateway_customer_id: true },
      where: {
        user_id: userId,
        payment_gateway_customer_id: And(Not(IsNull()), Not('')),
      },
      order: { created_at: 'DESC' },
    });
    return subscription?.payment_gateway_customer_id ?? null;
  }
}

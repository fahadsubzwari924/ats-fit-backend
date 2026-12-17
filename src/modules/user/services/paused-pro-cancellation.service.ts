import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionStatus } from '../../subscription/enums/subscription-status.enum';
import { CreemService } from '../../subscription/externals/services/creem.service';
import { CREEM_CLOSED_SUBSCRIPTION_STATUSES } from '../../../shared/constants/account-deletion.constants';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { MESSAGES } from '../../../shared/constants/messages';
import {
  BadGatewayException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';

/**
 * A paused Pro shows as ended to the user but can be resumed and charge
 * again, so deleting the account cancels it at Creem first (immediately).
 * Calls Creem directly: `SubscriptionService.cancelUserSubscription` is the
 * user's scheduled cancel and keeps its own rules.
 */
@Injectable()
export class PausedProCancellationService {
  private readonly logger = new Logger(PausedProCancellationService.name);

  constructor(
    @InjectRepository(UserSubscription)
    private readonly subscriptionRepository: Repository<UserSubscription>,
    private readonly creemService: CreemService,
  ) {}

  /** 502 PAUSED_PRO_CANCEL_FAILED when Creem can't confirm the cancel. */
  async cancelPausedPro(userId: string): Promise<void> {
    const pausedSubscriptions = await this.subscriptionRepository.find({
      select: { id: true, payment_gateway_subscription_id: true },
      where: { user_id: userId, status: SubscriptionStatus.PAUSED },
    });
    for (const subscription of pausedSubscriptions) {
      await this.cancelAtCreem(subscription.payment_gateway_subscription_id);
    }
  }

  private async cancelAtCreem(gatewaySubscriptionId: string): Promise<void> {
    try {
      await this.creemService.cancelSubscription(
        gatewaySubscriptionId,
        'immediate',
      );
      this.logger.log(
        `Paused subscription ${gatewaySubscriptionId} cancelled at Creem before account deletion`,
      );
    } catch (cancelError) {
      if (await this.isClosedAtCreem(gatewaySubscriptionId, cancelError)) {
        return;
      }
      this.logger.error(
        `Could not cancel paused subscription ${gatewaySubscriptionId} at Creem; account not deleted`,
        { error: (cancelError as Error)?.message },
      );
      throw new BadGatewayException(
        MESSAGES.PAUSED_PRO_CANCEL_FAILED,
        ERROR_CODES.PAUSED_PRO_CANCEL_FAILED,
      );
    }
  }

  /**
   * "Already cancelled" counts as done: Creem doesn't know the
   * subscription (404), or it reports it canceled or expired.
   */
  private async isClosedAtCreem(
    gatewaySubscriptionId: string,
    cancelError: unknown,
  ): Promise<boolean> {
    if (cancelError instanceof NotFoundException) return true;
    try {
      const creemSubscription = await this.creemService.getSubscription(
        gatewaySubscriptionId,
      );
      return CREEM_CLOSED_SUBSCRIPTION_STATUSES.includes(
        String(creemSubscription.status),
      );
    } catch (lookupError) {
      return lookupError instanceof NotFoundException;
    }
  }
}

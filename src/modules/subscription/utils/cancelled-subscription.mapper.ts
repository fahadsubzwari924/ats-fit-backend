import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { CancelledSubscriptionSummary } from '../interfaces/cancelled-subscription.interface';

export function toCancelledSubscriptionSummary(
  subscription: UserSubscription,
): CancelledSubscriptionSummary {
  return {
    id: subscription.id,
    status: subscription.status,
    endsOn: subscription.ends_at,
  };
}

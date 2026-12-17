import { UserSubscription } from '../../database/entities/user-subscription.entity';
import {
  CANCELLING_STATUS,
  OPEN_ENDED_PAID_STATUSES,
} from '../constants/subscription-access.constants';

/**
 * True when this subscription still makes the user a paying Pro customer:
 * active, past due, or cancelling with time left in the paid period.
 */
export function hasPaidAccess(
  subscription: Pick<UserSubscription, 'status' | 'ends_at'>,
  now: Date,
): boolean {
  if (OPEN_ENDED_PAID_STATUSES.includes(subscription.status)) return true;
  return (
    subscription.status === CANCELLING_STATUS && subscription.ends_at > now
  );
}

/** True when a cancelling subscription's paid period is already over. */
export function isOverdueCancellation(
  subscription: Pick<UserSubscription, 'status' | 'ends_at'>,
  now: Date,
): boolean {
  return (
    subscription.status === CANCELLING_STATUS && subscription.ends_at <= now
  );
}

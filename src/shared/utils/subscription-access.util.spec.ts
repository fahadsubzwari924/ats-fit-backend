import { SubscriptionStatus } from '../../modules/subscription/enums/subscription-status.enum';
import {
  hasPaidAccess,
  isOverdueCancellation,
} from './subscription-access.util';

describe('subscription access', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const later = new Date('2027-01-10T00:00:00Z');
  const earlier = new Date('2026-12-15T00:00:00Z');

  it.each([
    [SubscriptionStatus.ACTIVE, earlier, true],
    [SubscriptionStatus.PAST_DUE, earlier, true],
    [SubscriptionStatus.SCHEDULED_CANCEL, later, true],
    [SubscriptionStatus.SCHEDULED_CANCEL, earlier, false],
    [SubscriptionStatus.SCHEDULED_CANCEL, now, false],
    [SubscriptionStatus.EXPIRED, later, false],
    [SubscriptionStatus.CANCELLED, later, false],
    [SubscriptionStatus.PAUSED, later, false],
  ])('%s ending %s → paid access %s', (status, ends_at, expected) => {
    expect(hasPaidAccess({ status, ends_at }, now)).toBe(expected);
  });

  it('flags only a cancelling row whose period is over as overdue', () => {
    expect(
      isOverdueCancellation(
        { status: SubscriptionStatus.SCHEDULED_CANCEL, ends_at: earlier },
        now,
      ),
    ).toBe(true);
    expect(
      isOverdueCancellation(
        { status: SubscriptionStatus.SCHEDULED_CANCEL, ends_at: later },
        now,
      ),
    ).toBe(false);
    expect(
      isOverdueCancellation(
        { status: SubscriptionStatus.PAST_DUE, ends_at: earlier },
        now,
      ),
    ).toBe(false);
  });
});

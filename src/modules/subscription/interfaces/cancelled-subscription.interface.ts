import { SubscriptionStatus } from '../enums/subscription-status.enum';

/**
 * `DELETE /subscriptions/:id/cancel` returns only this: no gateway
 * subscription or customer ids (same rule as GET /subscriptions/me).
 */
export interface CancelledSubscriptionSummary {
  /** Our own subscription id (the one the client sent). */
  id: string;
  status: SubscriptionStatus;
  /** When the paid period ends and Pro stops. */
  endsOn: Date;
}

/**
 * SQL for a payment row's date: when the gateway created the event, else
 * when we stored it. Used to order and date the payments list and
 * `/subscriptions/me`'s lastPayment / paymentFailed.
 */
export const PAYMENT_DATE_SQL =
  'COALESCE(payment.event_occurred_at, payment.created_at)';

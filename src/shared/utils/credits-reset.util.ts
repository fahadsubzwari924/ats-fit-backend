/**
 * Credits are counted per calendar month (`usage_tracking.month`/`year`),
 * so they reset at 00:00 UTC on the 1st of the next month for every plan.
 */
export function nextCreditsResetDate(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

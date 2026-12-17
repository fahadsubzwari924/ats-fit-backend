import { CreditsMonth } from '../interfaces/credits-month.interface';

/**
 * Credits are counted per calendar month (`usage_tracking.month`/`year`),
 * so they reset at 00:00 UTC on the 1st of the next month for every plan.
 */
export function nextCreditsResetDate(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** 00:00 UTC on the 1st of the month `now` falls in. */
export function currentCreditsMonthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** The UTC month/year a use at `now` is counted under. */
export function creditsMonthOf(now: Date = new Date()): CreditsMonth {
  return { month: now.getUTCMonth() + 1, year: now.getUTCFullYear() };
}

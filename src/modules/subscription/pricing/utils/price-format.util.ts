import { PRICING_CONSTANTS } from '../constants/pricing.constants';

const { MINOR_UNITS_PER_MAJOR, DISPLAY_LOCALE } = PRICING_CONSTANTS;

export function centsToMajorUnits(amountCents: number): number {
  return amountCents / MINOR_UNITS_PER_MAJOR;
}

export function majorUnitsToCents(amount: number): number {
  return Math.round(amount * MINOR_UNITS_PER_MAJOR);
}

/**
 * Formats an amount for people: "$8", "$89", "$7.50" (no ".00" when whole).
 */
export function formatPrice(amountCents: number, currency: string): string {
  const isWhole = amountCents % MINOR_UNITS_PER_MAJOR === 0;
  return new Intl.NumberFormat(DISPLAY_LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(centsToMajorUnits(amountCents));
}

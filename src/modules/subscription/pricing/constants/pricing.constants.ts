/**
 * Plan pricing. Amounts are never stored here: the payment provider is the
 * source of truth and `subscription_plans.price` keeps the last-known value.
 */
export const PRICING_CONSTANTS = {
  REDIS_PROVIDER_TOKEN: 'PRICING_REDIS',
  CACHE_KEY_PREFIX: 'pricing:product',
  CACHE_TTL_SECONDS: 60 * 60,
  /** A slow provider must not hold the public plans endpoint open. */
  PROVIDER_TIMEOUT_MS: 4000,
  MINOR_UNITS_PER_MAJOR: 100,
  DISPLAY_LOCALE: 'en-US',
  FOUNDING_PLAN_NAME_SUFFIX: ' (Founding)',
  FOUNDING_PRODUCT_ID_ENV: 'CREEM_PRO_FOUNDING_PRODUCT_ID',
  MONTHS_PER_YEAR: 12,
  /** Shown on the yearly plan, after its features, when it costs less. */
  ANNUAL_SAVINGS_FEATURE: (percent: number) => `Best value — save ${percent}%`,
} as const;

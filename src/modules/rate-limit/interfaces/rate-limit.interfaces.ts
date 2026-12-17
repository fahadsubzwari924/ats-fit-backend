/**
 * Result of a single rate-limit check for one feature.
 */
export interface RateLimitResult {
  allowed: boolean;
  currentUsage: number;
  limit: number;
  remaining: number;
  /** When credits reset: 00:00 UTC on the 1st of next month, every plan. */
  resetDate: Date;
  /** 00:00 UTC on the 1st of this month. */
  cycleStart: Date;
  usagePercentage: number;
}

/**
 * Formatted usage entry returned by GET /users/feature-usage.
 */
export interface FormattedFeatureUsage {
  feature: string;
  allowed: number;
  remaining: number;
  used: number;
  usagePercentage: string;
  /** When credits reset: 00:00 UTC on the 1st of next month, every plan. */
  resetDate: Date;
  /** 00:00 UTC on the 1st of this month. */
  cycleStart: Date;
  /** Whole days remaining until `resetDate` (≥ 0). */
  daysRemaining: number;
  /** When the paid subscription renews (as GET /subscriptions/me), else null. */
  renewsOn: Date | null;
}

/**
 * Aggregated usage stats returned by getUserUsageStats().
 * FREEMIUM: resume_generation + cover_letter + job_relevance_score.
 * PREMIUM:  resume_generation + cover_letter + resume_batch_generation + job_relevance_score.
 */
export interface UserUsageStats {
  resume_generation: RateLimitResult;
  cover_letter: RateLimitResult;
  job_relevance_score: RateLimitResult;
  resume_batch_generation?: RateLimitResult;
}

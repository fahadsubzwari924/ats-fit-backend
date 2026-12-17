export interface IFeatureUsage {
  feature: string;
  allowed: number;
  remaining: number;
  used: number;
  usagePercentage: string;
  /** When credits reset: 00:00 UTC on the 1st of next month, every plan. */
  resetDate: Date;
  /** 00:00 UTC on the 1st of this month. */
  cycleStart: Date;
  /** Whole days remaining until `resetDate`. */
  daysRemaining: number;
  /** When the paid subscription renews (as GET /subscriptions/me), else null. */
  renewsOn?: Date | null;
}

/**
 * Founding offer shown after beta ends. Amounts come from the payment
 * provider; they are null when no amount is known (never a guessed number).
 */
export interface PostExpiryOffer {
  eligible: true;
  /** Founding amount in major units (e.g. 8). */
  price_monthly: number | null;
  /** @deprecated alias of `price_monthly` */
  monthly_price_usd: number | null;
  price_monthly_cents: number | null;
  currency: string | null;
  /** e.g. "$8" */
  display_price: string | null;
  /** Regular Pro Monthly amount, e.g. "$12" */
  regular_display_price: string | null;
  /** Whole-percent saving against the regular amount. */
  discount_pct: number | null;
}

export class BetaStatusResponseDto {
  status: 'pending' | 'active' | 'expired' | 'not_invited';
  is_beta_user: boolean;
  has_pending_redemption: boolean;
  beta_access_until: Date | null;
  days_remaining: number | null;
  founding_rate_locked: boolean;
  post_expiry_offer: PostExpiryOffer | null;
}

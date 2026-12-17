import { FoundingOfferPrices } from '../../subscription/pricing/interfaces/plan-price.interface';
import {
  centsToMajorUnits,
  formatPrice,
} from '../../subscription/pricing/utils/price-format.util';
import { PostExpiryOffer } from '../dtos/beta-status-response.dto';

const PERCENT = 100;

/** The post-expiry founding offer, priced from the payment provider. */
export function buildPostExpiryOffer(
  prices: FoundingOfferPrices | null,
): PostExpiryOffer {
  if (!prices) {
    return {
      eligible: true,
      price_monthly: null,
      monthly_price_usd: null,
      price_monthly_cents: null,
      currency: null,
      display_price: null,
      regular_display_price: null,
      discount_pct: null,
    };
  }

  const { founding, regular } = prices;
  const foundingMajor = centsToMajorUnits(founding.amountCents);
  const isComparable =
    founding.currency === regular.currency && regular.amountCents > 0;

  return {
    eligible: true,
    price_monthly: foundingMajor,
    monthly_price_usd: foundingMajor,
    price_monthly_cents: founding.amountCents,
    currency: founding.currency,
    display_price: formatPrice(founding.amountCents, founding.currency),
    regular_display_price: formatPrice(regular.amountCents, regular.currency),
    discount_pct: isComparable
      ? Math.round(PERCENT * (1 - founding.amountCents / regular.amountCents))
      : null,
  };
}

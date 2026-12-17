import { FoundingOfferPrices } from '../../subscription/pricing/interfaces/plan-price.interface';
import { formatPrice } from '../../subscription/pricing/utils/price-format.util';

/** Brevo params for templates that quote the founding offer ("$8", "$12"). */
export function foundingPriceEmailParams(prices: FoundingOfferPrices): {
  founding_price: string;
  regular_price: string;
} {
  return {
    founding_price: formatPrice(
      prices.founding.amountCents,
      prices.founding.currency,
    ),
    regular_price: formatPrice(
      prices.regular.amountCents,
      prices.regular.currency,
    ),
  };
}

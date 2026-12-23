import { rangeForPlace, type CostLevel, type EurRange } from "@/lib/pricing/cityCosts";
import { estimateFromEur, multiplyPrice } from "@/lib/pricing/price";
import type { Currency, Price } from "@/types/travel";

/*
 * Activity prices per person are our own rough assumptions, like the flight and
 * stay ones. No ticket seller was asked, and the budget is not an input.
 */
export const ACTIVITY_ESTIMATE_LABEL = "Estimate, ticket price not checked";

const PER_PERSON_EUR: Record<CostLevel, EurRange> = {
  low: { lowEur: 10, highEur: 35 },
  moderate: { lowEur: 15, highEur: 55 },
  high: { lowEur: 20, highEur: 75 },
  "very-high": { lowEur: 30, highEur: 95 },
};
const TYPICAL_PRICE_SPREAD = 0.35;

/** Estimated price for all travellers. `typicalEur` narrows it down when we have a view on this activity. */
export function estimateActivity(params: {
  city: string;
  country: string;
  travelers: number;
  currency: Currency;
  typicalEur?: number;
}): Price {
  const { city, country, typicalEur } = params;
  const range =
    typicalEur === undefined
      ? rangeForPlace(PER_PERSON_EUR, city, country)
      : {
          lowEur: typicalEur * (1 - TYPICAL_PRICE_SPREAD),
          highEur: typicalEur * (1 + TYPICAL_PRICE_SPREAD),
        };
  const perPerson = estimateFromEur({
    ...range,
    currency: params.currency,
    sourceLabel: ACTIVITY_ESTIMATE_LABEL,
  });
  return multiplyPrice(perPerson, Math.max(1, params.travelers));
}

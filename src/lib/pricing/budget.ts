import { formatPriceRange } from "@/lib/pricing/price";
import {
  formatMoney,
  type Currency,
  type ItineraryCard,
} from "@/types/travel";

/*
 * The budget filters and ranks finished prices. Nothing in this file may
 * change a price.
 */
/** Flight and stay, like the price on a card. Things to do are optional extras. */
export interface TripCost {
  /** With the stay the trip is shown with. */
  total: number;
  /** The range that total is the middle of. */
  shownLow: number;
  shownHigh: number;
  /** With the cheapest of its stay options. */
  cheapestTotal: number;
  /** The range that cheapestTotal is the middle of. */
  cheapestLow: number;
  cheapestHigh: number;
}

export function getTripCost(
  card: Pick<ItineraryCard, "flight" | "stay" | "stayOptions">
): TripCost {
  const base = card.flight.price.amount;
  const cheapest = [card.stay, ...(card.stayOptions ?? [])]
    .map((stay) => stay.price)
    .reduce((best, price) => (price.amount < best.amount ? price : best));
  return {
    total: Math.round(base + card.stay.price.amount),
    shownLow: card.flight.price.low + card.stay.price.low,
    shownHigh: card.flight.price.high + card.stay.price.high,
    cheapestTotal: Math.round(base + cheapest.amount),
    cheapestLow: card.flight.price.low + cheapest.low,
    cheapestHigh: card.flight.price.high + cheapest.high,
  };
}

/** What `ItineraryCard.estimatedTotal` holds: flight, stay and all things to do. */
export function getFullTotal(
  card: Pick<ItineraryCard, "flight" | "stay" | "activities">
): number {
  return Math.round(
    card.activities.reduce(
      (sum, activity) => sum + activity.price.amount,
      card.flight.price.amount + card.stay.price.amount
    )
  );
}

/** A budget is rarely exact: a trip may cost this much of it and still be suggested. */
export const BUDGET_FLEXIBILITY = 1.1;

/**
 * The stay a trip is shown with: the best one that keeps the whole trip near the
 * budget, else the cheapest. This is how trips follow a budget: a larger one gets
 * better stays and farther places, but each of them costs the same for everyone.
 */
export function pickStayForBudget<T extends { price: { amount: number } }>(
  stays: T[],
  otherCosts: number,
  budget?: number
): T {
  const byPrice = [...stays].sort((a, b) => a.price.amount - b.price.amount);
  if (budget === undefined) return byPrice[Math.floor((byPrice.length - 1) / 2)];
  return (
    byPrice.findLast(
      (stay) => otherCosts + stay.price.amount <= budget * BUDGET_FLEXIBILITY
    ) ?? byPrice[0]
  );
}

/** Without a budget every trip fits. */
export function fitsBudget(cost: TripCost, budget?: number): boolean {
  return budget === undefined || cost.cheapestTotal <= budget * BUDGET_FLEXIBILITY;
}

/**
 * What a range means for a budget. It never claims more than the range allows:
 * only a trip whose upper end fits is said to fit.
 */
export function describeFit(
  range: { low: number; high: number },
  budget: number,
  currency: Currency
): string {
  const limit = formatMoney(budget, currency);
  if (range.high <= budget) return `fits your ${limit}`;
  if (range.low > budget) return `over your ${limit}`;
  return (range.low + range.high) / 2 <= budget
    ? `might fit your ${limit}`
    : `probably over your ${limit}`;
}

/** Says so when not one of all the trips for a search is likely to fit. */
export function describeBudgetGap(
  all: TripCost[],
  budget: number | undefined,
  currency: Currency
): string | undefined {
  if (budget === undefined || all.length === 0) return undefined;
  if (all.some((cost) => fitsBudget(cost, budget))) return undefined;
  const cheapest = all.reduce((best, cost) =>
    cost.cheapestTotal < best.cheapestTotal ? cost : best
  );
  return `None of these trips is likely to fit ${formatMoney(budget, currency)}. The cheapest is ${formatPriceRange(cheapest.cheapestLow, cheapest.cheapestHigh, currency)}.`;
}

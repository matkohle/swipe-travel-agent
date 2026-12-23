import {
  formatMoney,
  type Currency,
  type ItineraryCard,
} from "@/types/travel";

/*
 * The budget filters and ranks finished prices. Nothing in this file may
 * change a price.
 */
export interface TripCost {
  /** With the stay the trip is shown with. */
  total: number;
  /** With the cheapest of its stay options. */
  cheapestTotal: number;
}

export function getTripCost(
  card: Pick<ItineraryCard, "flight" | "stay" | "stayOptions" | "activities">
): TripCost {
  const base = card.activities.reduce(
    (sum, activity) => sum + activity.price.amount,
    card.flight.price.amount
  );
  const stays = [card.stay, ...(card.stayOptions ?? [])];
  return {
    total: Math.round(base + card.stay.price.amount),
    cheapestTotal: Math.round(
      base + Math.min(...stays.map((stay) => stay.price.amount))
    ),
  };
}

export function fitsBudget(cost: TripCost, budget: number): boolean {
  return cost.cheapestTotal <= budget;
}

/** Says how many of the shown trips miss the budget and by how much. */
export function describeBudgetGap(
  shown: TripCost[],
  budget: number,
  currency: Currency
): string | undefined {
  const limit = formatMoney(budget, currency);
  const over = shown.filter((cost) => !fitsBudget(cost, budget));
  if (over.length === 0) {
    const tight = shown.filter((cost) => cost.total > budget).length;
    if (tight === 0) return undefined;
    return tight === shown.length
      ? `These trips fit ${limit} only with their cheapest stay.`
      : `${tight} of these trips ${tight === 1 ? "fits" : "fit"} ${limit} only with the cheapest stay.`;
  }

  const gap = formatMoney(
    Math.min(...over.map((cost) => cost.cheapestTotal)) - budget,
    currency
  );
  const fitting = shown.length - over.length;
  return fitting === 0
    ? `No trip we found fits ${limit}. These are the cheapest ones, starting about ${gap} over budget with the cheapest stay.`
    : `Only ${fitting} of these trips ${fitting === 1 ? "fits" : "fit"} ${limit}. The others are the next cheapest, starting about ${gap} over budget with the cheapest stay.`;
}

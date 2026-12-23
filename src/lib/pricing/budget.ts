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
  /** With the cheapest of its stay options. */
  cheapestTotal: number;
  /** The range that total is the middle of. */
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

/** Without a budget every trip fits. */
export function fitsBudget(cost: TripCost, budget?: number): boolean {
  return budget === undefined || cost.cheapestTotal <= budget;
}

/**
 * Says so when none of the shown trips fits. Trips that miss the budget come last,
 * so this stays true for every later card. Each card tells its own gap.
 */
export function describeBudgetGap(
  shown: TripCost[],
  budget: number | undefined,
  currency: Currency
): string | undefined {
  if (budget === undefined || shown.length === 0) return undefined;
  if (shown.some((cost) => fitsBudget(cost, budget))) return undefined;
  const gap = Math.min(...shown.map((cost) => cost.cheapestTotal)) - budget;
  return `None of these trips fits ${formatMoney(budget, currency)}. The cheapest is about ${formatMoney(gap, currency)} over budget.`;
}

import { getFullTotal } from "@/lib/pricing/budget";
import type { ItineraryCard, StaySummary } from "@/types/travel";

/** Longest list of stays shown for one trip. */
export const MAX_STAY_OPTIONS = 8;

/** Totals after flight, stay or things to do changed. The budget stays the same. */
export function withNewTotals(card: ItineraryCard, before: ItineraryCard): ItineraryCard {
  const estimatedTotal = getFullTotal(card);
  return {
    ...card,
    estimatedTotal,
    ...(before.budgetDelta !== undefined
      ? {
          budgetDelta: Math.round(
            before.estimatedTotal + before.budgetDelta - estimatedTotal
          ),
        }
      : {}),
  };
}

/** The trip with another stay. One that is not in the list yet joins it. */
export function withPickedHotel(card: ItineraryCard, hotel: StaySummary): ItineraryCard {
  const options = card.stayOptions ?? [card.stay];
  const isListed = options.some(({ name }) => name === hotel.name);
  // Looked-up hotels and price levels do not belong in one list.
  const comparable = options.filter(
    ({ price }) => (price.basis === "estimate") === (hotel.price.basis === "estimate")
  );
  return withNewTotals(
    {
      ...card,
      stay: hotel,
      stayOptions: isListed
        ? options
        : [hotel, ...comparable].slice(0, MAX_STAY_OPTIONS),
    },
    card
  );
}

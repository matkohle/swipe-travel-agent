import {
  enrichItineraryWithLiveTravelData,
} from "@/lib/search/travelEngines";
import { SearchSession } from "@/lib/search/providers/session";
import type { ItineraryCard, TripBrief, UserApiKeys } from "@/types/travel";

/** Hotels to choose from once someone looks at a single trip. */
const STAYS_TO_COMPARE = 6;

/** The search that leads to exactly this trip. */
export function briefOf(card: ItineraryCard): TripBrief {
  return {
    originCity: card.flight.originIata,
    originIata: card.flight.originIata,
    ...(card.budgetDelta !== undefined
      ? { totalBudget: Math.round(card.estimatedTotal + card.budgetDelta) }
      : {}),
    currency: card.currency,
    timeframeMode: "exact",
    startDate: card.resolvedStartDate,
    endDate: card.resolvedEndDate,
    flexibleDays: card.durationDays,
    flexibleWindow: "Exact dates",
    travelers: card.travelers,
    preferredRegion: "anywhere",
    tripKinds: [],
    includeActivities: card.activities.length > 0,
  };
}

/** Looks up flight and hotels for one trip. What nobody answers for stays an estimate. */
export async function checkPrices(
  card: ItineraryCard,
  keys: UserApiKeys,
  brief: TripBrief = briefOf(card)
): Promise<ItineraryCard> {
  const { card: checked } = await enrichItineraryWithLiveTravelData(
    card,
    brief,
    keys,
    new SearchSession(),
    STAYS_TO_COMPARE
  );
  // The photo a person already saw stays.
  return {
    ...checked,
    heroImageUrl: card.heroImageUrl,
    heroAccentColor: card.heroAccentColor,
  };
}

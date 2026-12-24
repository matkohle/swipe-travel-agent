import { destinationByIata } from "@/data/destinations";
import { resolveTripDates } from "@/lib/booking/links";
import { buildPlaceCards, generateOfflineBatch } from "@/lib/demo/offlineData";
import { MAX_NIGHTS, MAX_PLACES, type SharedRound } from "@/lib/together/link";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import type {
  Currency,
  ItineraryCard,
  LearnedTasteProfile,
  TripBrief,
} from "@/types/travel";

/** Swiping together is about two people going, so prices are for two. */
export const TOGETHER_TRAVELERS = 2;

export interface Departure {
  city: string;
  iata: string;
  currency: Currency;
}

/** The search behind a shared deck. Without a departure nothing has a flight. */
export function togetherBrief(
  search: Partial<TripBrief>,
  departure: Departure | null
): TripBrief {
  return {
    ...DEFAULT_TRIP_BRIEF,
    ...search,
    originCity: departure?.city ?? "",
    originIata: departure?.iata ?? "",
    currency: departure?.currency ?? DEFAULT_TRIP_BRIEF.currency,
    travelers: TOGETHER_TRAVELERS,
    totalBudget: undefined,
    includeActivities: true,
  };
}

/** The ten places of a new round: saved ones of this search first, then more for it. */
export function pickRoundPlaces({
  brief,
  savedTrips,
  taste,
  excludeCountries,
}: {
  brief: TripBrief;
  savedTrips: ItineraryCard[];
  taste: LearnedTasteProfile;
  excludeCountries: string[];
}): { places: string[]; isSavedLeftOut: boolean } {
  const { startDate, durationDays } = resolveTripDates(brief);
  const origin = brief.originIata.toUpperCase();
  // Flexible dates move from day to day, so the month stands for "this search".
  const ofThisSearch = savedTrips.filter(
    (trip) =>
      trip.flight.originIata === origin &&
      trip.stay.nights === durationDays &&
      trip.resolvedStartDate.slice(0, 7) === startDate.slice(0, 7)
  );
  const inCatalogue = ofThisSearch.flatMap((trip) => {
    const place = destinationByIata(trip.destinationIata);
    return place && place.iata !== origin ? [place.iata] : [];
  });
  const places = [...new Set(inCatalogue)].slice(0, MAX_PLACES);

  // Passed places only come back when there would otherwise be too few.
  for (const passed of [taste.excludedDestinations, []]) {
    if (places.length >= MAX_PLACES) break;
    const { itineraries } = generateOfflineBatch({
      brief,
      tasteProfile: taste,
      excludeDestinations: [...passed, ...places],
      excludeCountries,
      count: MAX_PLACES - places.length,
      batchIndex: 0,
    });
    for (const card of itineraries) {
      if (!places.includes(card.destinationIata)) places.push(card.destinationIata);
    }
  }
  return { places, isSavedLeftOut: inCatalogue.length < ofThisSearch.length };
}

export interface SharedPlace {
  card: ItineraryCard;
  /** False while nobody said where they fly from, or when they start there. */
  hasFlight: boolean;
  /** The line on the card. */
  reason: string;
  /** What the price covers, when there is no flight in it. */
  stayOnly?: string;
}

export function sharedPlaces(places: string[], brief: TripBrief): SharedPlace[] {
  return buildPlaceCards(places, brief).map((card) => {
    const hasFlight = card.flight.originIata !== "";
    const { nights } = card.stay;
    const stay = `Estimate for ${TOGETHER_TRAVELERS} people: ${nights} ${nights === 1 ? "night" : "nights"}, comfortable stay`;
    return {
      card,
      hasFlight,
      reason: hasFlight ? card.whyThisFits : card.tagline,
      ...(hasFlight
        ? {}
        : {
            stayOnly:
              card.destinationIata === brief.originIata
                ? `${stay}. You start here.`
                : `${stay}, without the flight`,
          }),
    };
  });
}

/** What goes into a link, for the places and dates of a search. */
export function newRound(
  places: string[],
  brief: TripBrief,
  first: boolean[]
): SharedRound {
  const { startDate, durationDays } = resolveTripDates(brief);
  return {
    places,
    startDate,
    nights: Math.min(MAX_NIGHTS, durationDays),
    kinds: brief.tripKinds,
    first,
  };
}

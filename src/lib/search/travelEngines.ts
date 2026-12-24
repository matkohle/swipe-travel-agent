import { destinationByIata } from "@/data/destinations";
import { BUDGET_FLEXIBILITY, pickStayForBudget } from "@/lib/pricing/budget";
import { livePrice } from "@/lib/pricing/price";
import {
  attachVerifiedBookingLinks,
  resolveTripDates,
} from "@/lib/booking/links";
import {
  isVerifiedDestinationImageUrl,
  resolveDestinationHeroImage,
} from "@/lib/constants/images";
import { fetchVerifiedCityPhoto } from "@/lib/search/destinationMedia";
import { airportDistanceKm, maxReasonableFlightMinutes } from "@/lib/search/geo";
import {
  airlinesOf,
  layoversOf,
  searchKiwi,
  type KiwiFlight,
  type KiwiLeg,
} from "@/lib/search/open/kiwi";
import { OpenServerError } from "@/lib/search/open/mcp";
import { searchTrivago } from "@/lib/search/open/trivago";
import { fetchDestinationWeatherHint } from "@/lib/search/openWeather";
import { TravelProviderError } from "@/lib/search/providers/errors";
import {
  formatDuration,
  isReasonableFlight,
  searchFlight,
  type FlightEngine,
  type FlightOffer,
} from "@/lib/search/providers/googleFlights";
import type { SearchSession } from "@/lib/search/providers/session";
import {
  pickDiverseStayCandidates,
  searchStays,
  type StayOffer,
  type StaySearch,
} from "@/lib/search/providers/stays";
import { CURRENCY_RATES_FROM_EUR } from "@/types/travel";
import type {
  Currency,
  FlightSearchSpec,
  ItineraryCard,
  LiveTravelEngine,
  StaySummary,
  TripBrief,
  UserApiKeys,
} from "@/types/travel";

export { isReasonableFlight } from "@/lib/search/providers/googleFlights";

export interface EnrichItineraryResult {
  card: ItineraryCard;
  engineUsed: LiveTravelEngine | "none";
  hasLiveFlight: boolean;
  hasLiveStay: boolean;
  hasDirectListing: boolean;
}

type EffectiveTravelKeys = ReturnType<typeof resolveEffectiveTravelKeys>;

/**
 * Resolves effective live travel engine keys from BYOK overrides and server environment.
 */
export function resolveEffectiveTravelKeys(keys?: UserApiKeys): {
  serpApiKey?: string;
  searchApiKey?: string;
  apifyApiToken?: string;
  configuredEngines: LiveTravelEngine[];
} {
  const serpApiKey =
    keys?.serpApiKey?.trim() || process.env.SERPAPI_API_KEY?.trim();
  const searchApiKey =
    keys?.searchApiKey?.trim() || process.env.SEARCHAPI_API_KEY?.trim();
  const apifyApiToken =
    keys?.apifyApiToken?.trim() || process.env.APIFY_API_TOKEN?.trim();

  const configuredEngines: LiveTravelEngine[] = [];
  if (serpApiKey) configuredEngines.push("serpapi");
  if (searchApiKey) configuredEngines.push("searchapi");
  if (apifyApiToken) configuredEngines.push("apify");

  return {
    ...(serpApiKey ? { serpApiKey } : {}),
    ...(searchApiKey ? { searchApiKey } : {}),
    ...(apifyApiToken ? { apifyApiToken } : {}),
    configuredEngines,
  };
}

/** Returns the key for a flight provider, or undefined if it is not configured. */
export function getFlightKey(
  keys: EffectiveTravelKeys,
  engine: FlightEngine
): string | undefined {
  return engine === "serpapi" ? keys.serpApiKey : keys.searchApiKey;
}

/**
 * Finds the best live fare. The second provider is tried only if the first one failed:
 * both read Google Flights, so "no results" from one will not improve with the other.
 * Problems are reported on the session; null means there is no live fare.
 */
export async function findLiveFlight(
  session: SearchSession,
  keys: EffectiveTravelKeys,
  search: FlightSearchSpec
): Promise<FlightOffer | null> {
  for (const engine of ["serpapi", "searchapi"] as const) {
    const apiKey = getFlightKey(keys, engine);
    if (!apiKey) continue;
    try {
      return await searchFlight(session, engine, apiKey, search);
    } catch (error) {
      if (!(error instanceof TravelProviderError)) throw error;
      session.report(error, "flights");
      if (error.kind === "no-results" || error.kind === "call-limit") break;
    }
  }
  return findKiwiFlight(search);
}

function toKiwiOffer(flight: KiwiFlight): FlightOffer {
  const { outbound, inbound } = flight;
  const longest = (leg: KiwiLeg) =>
    Math.max(0, ...layoversOf(leg).map(({ hours }) => hours * 60));
  const slower =
    inbound && inbound.durationSeconds > outbound.durationSeconds ? inbound : outbound;
  const flightNumber = outbound.segments[0].flightNumber;
  return {
    engine: "kiwi",
    price: Math.round(flight.price),
    airline: [...new Set([outbound, ...(inbound ? [inbound] : [])].map(airlinesOf))].join(" / "),
    durationText: formatDuration(Math.round(outbound.durationSeconds / 60)),
    // Judged by the slower direction, as both are on this ticket.
    totalMinutes: Math.round(slower.durationSeconds / 60),
    maxLayoverMinutes: Math.max(longest(outbound), inbound ? longest(inbound) : 0),
    stops: Math.max(outbound.stops, inbound?.stops ?? 0),
    departureTime: outbound.departureTime.slice(11, 16),
    arrivalTime: outbound.arrivalTime.slice(11, 16),
    ...(flightNumber ? { flightNumber } : {}),
    bookingUrl: flight.bookingUrl,
  };
}

const SHORT_ROUTE_KM = 3500;
/** What an hour less in transit and one change less are worth to one person. Our own guess. */
const HOUR_EUR = 15;
const STOP_EUR = 20;

/** Real fares without a key. Null when the server does not answer, so the estimate stays. */
export async function findKiwiFlight(
  search: FlightSearchSpec,
  options: {
    nonstopOnly?: boolean;
    /** Throws OpenServerError if nobody answered, which is not the same as no flight. */
    throwsOnSilence?: boolean;
  } = {}
): Promise<FlightOffer | null> {
  const [first, second] = search.legs;
  if (search.tripType === "multi-city") return null;
  const ask = (nonstopOnly: boolean) =>
    searchKiwi({
      from: first.originIata,
      to: first.destinationIata,
      departure: first.date,
      ...(second ? { returnDate: second.date } : {}),
      travelers: search.travelers,
      currency: search.currency,
      ...(nonstopOnly ? { nonstopOnly } : {}),
    });
  try {
    let flights = await ask(options.nonstopOnly ?? false);
    const km = airportDistanceKm(first.originIata, first.destinationIata);
    const hasNonstop = flights.some(({ outbound }) => outbound.stops === 0);
    // Only the cheapest flights come back, and on short routes those are often detours.
    if (!hasNonstop && !options.nonstopOnly && km !== undefined && km < SHORT_ROUTE_KM) {
      const nonstop = await ask(true).catch((): KiwiFlight[] => []);
      flights = [...flights, ...nonstop];
    }
    const maxTotalMinutes = maxReasonableFlightMinutes(
      first.originIata,
      first.destinationIata
    );
    const offers = flights
      .map(toKiwiOffer)
      .filter((offer) => isReasonableFlight({ ...offer, maxTotalMinutes }));
    const rate = CURRENCY_RATES_FROM_EUR[search.currency];
    const effort = ({ stops, totalMinutes = 0 }: FlightOffer) =>
      search.travelers * rate * (stops * STOP_EUR + (totalMinutes / 60) * HOUR_EUR);
    return (
      offers.sort((a, b) => a.price + effort(a) - (b.price + effort(b)))[0] ?? null
    );
  } catch (error) {
    if (!(error instanceof OpenServerError) || options.throwsOnSilence) throw error;
    return null;
  }
}

/**
 * Finds live stays: with a key from the first provider that answers, which picks
 * three, else every hotel trivago shows. `pickStaysForBudget` chooses among them.
 */
export async function findLiveStays(
  session: SearchSession,
  keys: EffectiveTravelKeys,
  search: StaySearch
): Promise<StayOffer[]> {
  const apiKeys = {
    serpapi: keys.serpApiKey,
    searchapi: keys.searchApiKey,
    apify: keys.apifyApiToken,
  };
  for (const engine of ["serpapi", "searchapi", "apify"] as const) {
    const apiKey = apiKeys[engine];
    if (!apiKey) continue;
    try {
      return await searchStays(session, engine, apiKey, search);
    } catch (error) {
      if (!(error instanceof TravelProviderError)) throw error;
      session.report(error, "stays");
      if (error.kind === "call-limit") break;
    }
  }
  try {
    return await searchTrivago(search);
  } catch (error) {
    if (!(error instanceof OpenServerError)) throw error;
    return [];
  }
}

function formatEngineSourceLabel(engine: LiveTravelEngine): string {
  switch (engine) {
    case "kiwi":
      return "Kiwi.com";
    case "trivago":
      return "trivago";
    case "serpapi":
      return "Live · SerpApi";
    case "searchapi":
      return "Live · SearchApi";
    case "apify":
      return "Live · Apify";
  }
}

function formatFlightSourceLabel(engine: LiveTravelEngine): string {
  switch (engine) {
    case "kiwi":
    case "trivago":
      return "Kiwi.com";
    case "serpapi":
      return "Google Flights · SerpApi";
    case "searchapi":
      return "Google Flights · SearchApi";
    case "apify":
      return "Google Flights · Live";
  }
}

function engineToGroundingMode(
  engine: LiveTravelEngine
): ItineraryCard["groundingMode"] {
  switch (engine) {
    case "kiwi":
      return "live-kiwi";
    case "trivago":
      return "live-trivago";
    case "serpapi":
      return "live-serpapi";
    case "searchapi":
      return "live-searchapi";
    case "apify":
      return "live-apify";
  }
}

export function liveStayToSummary(
  liveStay: StayOffer,
  nights: number,
  checkIn: string,
  checkOut: string,
  currency: Currency,
  checkedAt: string
): StaySummary {
  return {
    name: liveStay.name,
    type: liveStay.type,
    neighborhood: liveStay.neighborhood,
    nights,
    nightlyRate: liveStay.nightlyRate,
    checkIn,
    checkOut,
    highlights: liveStay.highlights,
    ...(liveStay.rating !== undefined ? { rating: liveStay.rating } : {}),
    ...(liveStay.ratingOutOf ? { ratingOutOf: liveStay.ratingOutOf } : {}),
    ...(liveStay.seller ? { seller: liveStay.seller } : {}),
    ...(liveStay.reviewCount !== undefined
      ? { reviewCount: liveStay.reviewCount }
      : {}),
    ...(liveStay.badges?.length ? { badges: liveStay.badges } : {}),
    ...(liveStay.photos?.length ? { photos: liveStay.photos } : {}),
    ...(liveStay.directListingUrl
      ? { directListingUrl: liveStay.directListingUrl }
      : {}),
    isDirectListing: liveStay.isDirectListing,
    isLivePrice: true,
    price: livePrice({
      amount: liveStay.totalPrice,
      currency,
      sourceLabel: formatEngineSourceLabel(liveStay.engine),
      checkedAt,
      sourceUrl: liveStay.directListingUrl,
    }),
    bookingLinks: [],
  };
}

/** Below this hardly any hotel is found, so the cheapest ones are shown instead. */
const MIN_NIGHTLY_LIMIT = 60;

function mergeWeatherVibeTag(
  vibeTags: string[],
  weatherHint: string | null
): string[] {
  if (!weatherHint) return vibeTags;
  const alreadyHasWeather = vibeTags.some((tag) => /°C|°F/i.test(tag));
  if (alreadyHasWeather) return vibeTags;
  if (vibeTags.length < 5) {
    return [...vibeTags, weatherHint];
  }
  return [...vibeTags.slice(0, 4), weatherHint];
}

/**
 * Enriches a candidate itinerary in parallel with verified Wikipedia/Wikimedia city photography,
 * live Open-Meteo weather context, live Google Flights fares, and up to 3 tiered Airbnb/hotel options.
 */
export async function enrichItineraryWithLiveTravelData(
  card: ItineraryCard,
  brief: TripBrief,
  keys: UserApiKeys,
  session: SearchSession,
  stayCount = 3
): Promise<EnrichItineraryResult> {
  const effectiveKeys = resolveEffectiveTravelKeys(keys);
  const resolvedDates = resolveTripDates(brief);
  const nights = Math.max(1, resolvedDates.durationDays);

  const destinationIata = card.destinationIata.trim().toUpperCase();
  // Narrows the search to stays worth showing; prices come from the provider.
  const budget = brief.totalBudget;
  const leftForStay =
    budget === undefined
      ? undefined
      : budget * BUDGET_FLEXIBILITY -
        card.activities.reduce(
          (sum, item) => sum + item.price.amount,
          card.flight.price.amount
        );
  const maxNightlyPrice =
    leftForStay === undefined
      ? undefined
      : Math.round(Math.max(MIN_NIGHTLY_LIMIT, leftForStay / nights));

  const [cityPhotoUrl, weatherHint, liveFlight, liveStays] = await Promise.all([
    fetchVerifiedCityPhoto(card.destinationCity, card.destinationCountry),
    fetchDestinationWeatherHint(card.destinationCity, card.destinationCountry),
    findLiveFlight(session, effectiveKeys, {
      tripType: "round-trip",
      legs: [
        {
          originIata: brief.originIata,
          destinationIata,
          date: resolvedDates.startDate,
        },
        {
          originIata: destinationIata,
          destinationIata: brief.originIata,
          date: resolvedDates.endDate,
        },
      ],
      travelers: brief.travelers,
      currency: brief.currency,
    }),
    findLiveStays(session, effectiveKeys, {
      city: card.destinationCity,
      country: card.destinationCountry,
      iata: destinationIata,
      area: destinationByIata(destinationIata)?.stayArea ?? card.stay.neighborhood,
      checkIn: resolvedDates.startDate,
      checkOut: resolvedDates.endDate,
      nights,
      travelers: brief.travelers,
      currency: brief.currency,
      ...(maxNightlyPrice ? { maxNightlyPrice } : {}),
      preferAirbnb: card.stay.type === "airbnb-apartment",
    }),
  ]);

  const now = new Date().toISOString();
  let updatedCard: ItineraryCard = { ...card };

  if (liveFlight) {
    const stopsLabel =
      liveFlight.stops === 0 ? "Nonstop" : `${liveFlight.stops} stop`;
    updatedCard = {
      ...updatedCard,
      flight: {
        airline: liveFlight.airline,
        routeSummary: `${brief.originIata} → ${destinationIata} · ${stopsLabel}`,
        stops: liveFlight.stops,
        durationText: liveFlight.durationText,
        originIata: brief.originIata,
        destinationIata: updatedCard.destinationIata,
        departureDate: resolvedDates.startDate,
        returnDate: resolvedDates.endDate,
        ...(liveFlight.flightNumber
          ? { flightNumber: liveFlight.flightNumber }
          : {}),
        ...(liveFlight.departureTime
          ? { departureTime: liveFlight.departureTime }
          : {}),
        ...(liveFlight.arrivalTime
          ? { arrivalTime: liveFlight.arrivalTime }
          : {}),
        ...(liveFlight.airlineLogoUrl
          ? { airlineLogoUrl: liveFlight.airlineLogoUrl }
          : {}),
        ...(liveFlight.bookingLookup
          ? { bookingLookup: liveFlight.bookingLookup }
          : {}),
        isLivePrice: true,
        price: livePrice({
          amount: liveFlight.price,
          currency: brief.currency,
          sourceLabel: formatFlightSourceLabel(liveFlight.engine),
          checkedAt: now,
          sourceUrl: liveFlight.bookingUrl ?? liveFlight.sourceUrl,
        }),
        bookingLinks: liveFlight.bookingUrl
          ? [
              {
                provider: "Kiwi.com",
                label: "Book on Kiwi.com",
                url: liveFlight.bookingUrl,
                kind: "direct",
              },
            ]
          : [],
      },
    };
  }

  const primaryLiveStay = liveStays.at(0);

  if (liveStays.length > 0) {
    const otherCosts = updatedCard.activities.reduce(
      (sum, item) => sum + item.price.amount,
      updatedCard.flight.price.amount
    );
    const picks = pickDiverseStayCandidates(
      liveStays,
      budget === undefined
        ? Number.POSITIVE_INFINITY
        : Math.max(0, budget * BUDGET_FLEXIBILITY - otherCosts) / nights,
      stayCount
    );
    const finalStayOptions = picks.map((stayItem) =>
      liveStayToSummary(
        stayItem,
        nights,
        resolvedDates.startDate,
        resolvedDates.endDate,
        brief.currency,
        now
      )
    );
    updatedCard = {
      ...updatedCard,
      stay: pickStayForBudget(finalStayOptions, otherCosts, budget),
      stayOptions: finalStayOptions,
    };
  }

  // With the real fare, another level may suit the budget better.
  if (liveStays.length === 0 && updatedCard.stay.comfortLevel && updatedCard.stayOptions) {
    updatedCard = {
      ...updatedCard,
      stay: pickStayForBudget(
        updatedCard.stayOptions,
        updatedCard.activities.reduce(
          (sum, item) => sum + item.price.amount,
          updatedCard.flight.price.amount
        ),
        budget
      ),
    };
  }

  // Hero photo priority: Wikipedia verified city photo -> real stay photo -> existing verified -> curated/SVG
  const verifiedStayPhoto = primaryLiveStay?.photos?.find((photo) =>
    isVerifiedDestinationImageUrl(photo)
  );
  const existingVerifiedHero =
    !card.heroImageUrl.startsWith("data:") &&
    isVerifiedDestinationImageUrl(card.heroImageUrl)
      ? card.heroImageUrl
      : undefined;

  const preferredHeroInput =
    cityPhotoUrl ?? verifiedStayPhoto ?? existingVerifiedHero;
  const resolvedHero = resolveDestinationHeroImage(
    card.destinationCity,
    card.destinationCountry,
    card.destinationIata,
    card.region,
    preferredHeroInput
  );

  const activitiesTotal = updatedCard.activities.reduce(
    (sum, item) => sum + item.price.amount,
    0
  );
  const estimatedTotal = Math.round(
    updatedCard.flight.price.amount +
      updatedCard.stay.price.amount +
      activitiesTotal
  );

  const detectedEngine = liveFlight?.engine ?? primaryLiveStay?.engine;
  const engineUsed: LiveTravelEngine | "none" = detectedEngine ?? "none";

  updatedCard = attachVerifiedBookingLinks(
    {
      ...updatedCard,
      vibeTags: mergeWeatherVibeTag(updatedCard.vibeTags, weatherHint),
      heroImageUrl: resolvedHero.url,
      heroImageFallbackUrl: resolvedHero.fallbackUrl,
      heroAccentColor: resolvedHero.accentColor,
      estimatedTotal,
      ...(budget !== undefined
        ? { budgetDelta: Math.round(budget - estimatedTotal) }
        : {}),
      ...(detectedEngine
        ? {
            groundingMode: engineToGroundingMode(detectedEngine),
            checkedAt: now,
          }
        : {}),
    },
    brief
  );

  return {
    card: updatedCard,
    engineUsed,
    hasLiveFlight: Boolean(liveFlight),
    hasLiveStay: liveStays.length > 0,
    hasDirectListing: Boolean(updatedCard.stay.isDirectListing),
  };
}

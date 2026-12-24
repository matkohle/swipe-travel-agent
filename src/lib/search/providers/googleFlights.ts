import { sanitizeExternalUrl } from "@/lib/booking/links";
import {
  BASE_MAX_FLIGHT_MINUTES,
  maxReasonableFlightMinutes,
} from "@/lib/search/geo";
import { TravelProviderError } from "@/lib/search/providers/errors";
import {
  asArray,
  asNumber,
  asRecord,
  asString,
} from "@/lib/search/providers/json";
import {
  requestProvider,
  type SearchSession,
} from "@/lib/search/providers/session";
import type {
  FlightBookingLookup,
  FlightBookingRequest,
  FlightSearchSpec,
} from "@/types/travel";

export type FlightEngine = FlightBookingLookup["provider"];

export interface FlightOffer {
  engine: FlightEngine | "kiwi";
  /** Price for all travelers. For round trips and multi-city this is the whole-trip price. */
  price: number;
  airline: string;
  flightNumber?: string;
  departureTime?: string;
  arrivalTime?: string;
  durationText: string;
  totalMinutes?: number;
  maxLayoverMinutes?: number;
  stops: number;
  airlineLogoUrl?: string;
  bookingLookup?: FlightBookingLookup;
  sourceUrl?: string;
  /** Opens this very flight on the seller's site. */
  bookingUrl?: string;
}

const FLIGHT_TIMEOUT_MS = 20_000;
const MAX_FLIGHT_STOPS = 1;
const MAX_LAYOVER_MINUTES = 240;

const ENDPOINTS: Record<FlightEngine, string> = {
  serpapi: "https://serpapi.com/search.json",
  searchapi: "https://www.searchapi.io/api/v1/search",
};

/** Parses duration strings like "2h 15m", "14h", or "55m" into total minutes. */
export function parseFlightDurationMinutes(
  durationText: string
): number | undefined {
  const normalized = durationText.trim().toLowerCase();
  const hours = Number(normalized.match(/(\d+)\s*h/)?.[1] ?? 0);
  const minutes = Number(normalized.match(/(\d+)\s*m/)?.[1] ?? 0);
  const total = hours * 60 + minutes;
  return total > 0 ? total : undefined;
}

/**
 * Judges a single flight between two cities: at most one stop, no layover over 4 hours,
 * and no marathon journeys. Planned multi-day stopovers are separate legs, so each leg
 * is judged on its own and the stopover itself never counts as a layover.
 */
export function isReasonableFlight(params: {
  stops: number;
  totalMinutes?: number;
  maxLayoverMinutes?: number;
  durationText?: string;
  /** Defaults to 16 hours; pass maxReasonableFlightMinutes() for a known route. */
  maxTotalMinutes?: number;
}): boolean {
  if (params.stops > MAX_FLIGHT_STOPS) return false;
  if ((params.maxLayoverMinutes ?? 0) > MAX_LAYOVER_MINUTES) return false;
  const minutes =
    params.totalMinutes ??
    (params.durationText
      ? parseFlightDurationMinutes(params.durationText)
      : undefined);
  return (
    minutes === undefined ||
    minutes <= (params.maxTotalMinutes ?? BASE_MAX_FLIGHT_MINUTES)
  );
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return `${rest}m`;
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}

/** Builds the search URL (without key). The two providers name nearly every option differently. */
export function buildFlightSearchUrl(
  engine: FlightEngine,
  search: FlightSearchSpec,
  token?: { kind: "departure" | "booking"; value: string }
): string {
  const isSerp = engine === "serpapi";
  const [first, second] = search.legs;
  const sp = new URLSearchParams({
    engine: "google_flights",
    hl: "en",
    currency: search.currency,
    adults: String(Math.min(9, search.travelers)),
  });

  if (isSerp) {
    sp.set(
      "type",
      { "round-trip": "1", "one-way": "2", "multi-city": "3" }[search.tripType]
    );
  } else {
    sp.set("flight_type", search.tripType.replace("-", "_"));
  }

  if (search.tripType === "multi-city") {
    sp.set(
      "multi_city_json",
      JSON.stringify(
        search.legs.map((leg) => ({
          departure_id: leg.originIata,
          arrival_id: leg.destinationIata,
          [isSerp ? "date" : "outbound_date"]: leg.date,
        }))
      )
    );
  } else {
    sp.set("departure_id", first.originIata);
    sp.set("arrival_id", first.destinationIata);
    sp.set("outbound_date", first.date);
    if (search.tripType === "round-trip" && second) {
      sp.set("return_date", second.date);
    }
  }

  if (token?.kind === "booking") {
    sp.set("booking_token", token.value);
  } else {
    // Sorting by price in one uncapped search replaces a capped search plus a retry.
    sp.set("stops", isSerp ? "2" : "one_stop_or_fewer");
    sp.set("sort_by", isSerp ? "2" : "price");
    if (token) sp.set("departure_token", token.value);
  }

  return `${ENDPOINTS[engine]}?${sp.toString()}`;
}

function readAirportTime(value: unknown): string | undefined {
  const airport = asRecord(value);
  const time = asString(airport?.time);
  const date = asString(airport?.date);
  // SearchApi splits date and time; SerpApi sends "YYYY-MM-DD HH:MM" in one field.
  return time && date && !time.includes(date) ? `${date} ${time}` : time;
}

function parseOption(
  raw: unknown,
  engine: FlightEngine,
  search: FlightSearchSpec
): FlightOffer | null {
  const option = asRecord(raw);
  const segments = asArray(option?.flights).map(asRecord);
  const firstSegment = segments[0];
  const lastSegment = segments.at(-1);
  const price = asNumber(option?.price);
  if (!option || !firstSegment || !lastSegment || !price) return null;

  const totalMinutes = asNumber(option.total_duration);
  const layovers = asArray(option.layovers)
    .map((layover) => asNumber(asRecord(layover)?.duration))
    .filter((minutes): minutes is number => minutes !== undefined);
  const flightNumber = asString(firstSegment.flight_number);
  const departureTime = readAirportTime(firstSegment.departure_airport);
  const arrivalTime = readAirportTime(lastSegment.arrival_airport);
  const airlineLogoUrl = sanitizeExternalUrl(
    asString(option.airline_logo) ?? asString(firstSegment.airline_logo)
  );
  const bookingToken = asString(option.booking_token);
  const departureToken = asString(option.departure_token);
  const token = bookingToken ?? departureToken;

  return {
    engine,
    price: Math.round(price),
    airline: asString(firstSegment.airline) ?? "Airline not listed",
    durationText: totalMinutes ? formatDuration(totalMinutes) : "Varies",
    stops: segments.length - 1,
    ...(flightNumber ? { flightNumber } : {}),
    ...(departureTime ? { departureTime } : {}),
    ...(arrivalTime ? { arrivalTime } : {}),
    ...(totalMinutes ? { totalMinutes } : {}),
    ...(layovers.length > 0
      ? { maxLayoverMinutes: Math.max(...layovers) }
      : {}),
    ...(airlineLogoUrl ? { airlineLogoUrl } : {}),
    ...(token
      ? {
          bookingLookup: {
            provider: engine,
            tokenKind: bookingToken ? "booking" : "departure",
            token,
            search,
          },
        }
      : {}),
  };
}

/** Trades price against stops and travel time, so a few euros never buys a much worse flight. */
export function scoreOffer(offer: FlightOffer): number {
  return (
    offer.price + offer.stops * 45 + Math.round((offer.totalMinutes ?? 240) * 0.15)
  );
}

/** Returns acceptable flights for one leg of the search, best first. */
export function parseFlightOffers(
  payload: unknown,
  engine: FlightEngine,
  search: FlightSearchSpec,
  legIndex = 0
): FlightOffer[] {
  const root = asRecord(payload);
  const leg = search.legs[legIndex] ?? search.legs[0];
  const maxTotalMinutes = maxReasonableFlightMinutes(
    leg.originIata,
    leg.destinationIata
  );
  const sourceUrl = sanitizeExternalUrl(
    asString(asRecord(root?.search_metadata)?.google_flights_url)
  );

  return [...asArray(root?.best_flights), ...asArray(root?.other_flights)]
    .map((raw) => parseOption(raw, engine, search))
    .filter((offer): offer is FlightOffer => offer !== null)
    .filter((offer) => isReasonableFlight({ ...offer, maxTotalMinutes }))
    .sort((a, b) => scoreOffer(a) - scoreOffer(b))
    .map((offer) => (sourceUrl ? { ...offer, sourceUrl } : offer));
}

/** One paid search. Returns the best acceptable flight, or throws TravelProviderError. */
export async function searchFlight(
  session: SearchSession,
  engine: FlightEngine,
  apiKey: string,
  search: FlightSearchSpec
): Promise<FlightOffer> {
  const payload = await requestProvider(session, {
    provider: engine,
    apiKey,
    url: buildFlightSearchUrl(engine, search),
    timeoutMs: FLIGHT_TIMEOUT_MS,
  });
  const best = parseFlightOffers(payload, engine, search)[0];
  if (!best) {
    throw new TravelProviderError({ kind: "no-results", provider: engine });
  }
  return best;
}

/* ---------- Booking links ---------- */

function parseSeller(value: unknown): FlightBookingRequest | null {
  const seller = asRecord(value);
  const request = asRecord(seller?.booking_request);
  const url = sanitizeExternalUrl(asString(request?.url));
  if (!seller || !url) return null;
  const postData = asString(request?.post_data);
  const price = asNumber(seller.price);
  return {
    url,
    bookWith: asString(seller.book_with) ?? "the seller",
    ...(postData ? { postData } : {}),
    ...(price ? { price: Math.round(price) } : {}),
    ...(typeof seller.airline === "boolean"
      ? { isAirlineDirect: seller.airline }
      : {}),
  };
}

/** Prefers one booking for the whole trip; falls back to a pair of separate tickets. */
export function parseBookingOptions(
  payload: unknown
): { options: FlightBookingRequest[]; separateTickets: boolean } | null {
  const rawOptions = asArray(asRecord(payload)?.booking_options).map(asRecord);

  for (const option of rawOptions) {
    // SerpApi nests a single booking under "together"; SearchApi puts it on the option.
    const single = parseSeller(option?.together) ?? parseSeller(option);
    if (single) return { options: [single], separateTickets: false };
  }

  for (const option of rawOptions) {
    const outbound = parseSeller(option?.departing ?? option?.departure);
    const inbound = parseSeller(option?.returning ?? option?.arrival);
    if (outbound && inbound) {
      return { options: [outbound, inbound], separateTickets: true };
    }
  }
  return null;
}

/**
 * Follows the documented token chain to a real booking link: pick each remaining flight
 * with a departure_token until the last one yields a booking_token, then load the sellers.
 * Costs one search per step, so call it only when the user wants to book.
 */
export async function resolveFlightBooking(
  session: SearchSession,
  apiKey: string,
  lookup: FlightBookingLookup
): Promise<{ options: FlightBookingRequest[]; separateTickets: boolean }> {
  const { provider, search } = lookup;
  const load = (kind: "departure" | "booking", value: string) =>
    requestProvider(session, {
      provider,
      apiKey,
      url: buildFlightSearchUrl(provider, search, { kind, value }),
      timeoutMs: FLIGHT_TIMEOUT_MS,
    });

  let current: Pick<FlightBookingLookup, "tokenKind" | "token"> = lookup;
  for (
    let legIndex = 1;
    current.tokenKind === "departure" && legIndex < search.legs.length;
    legIndex += 1
  ) {
    const payload = await load("departure", current.token);
    const next = parseFlightOffers(payload, provider, search, legIndex).find(
      (offer) => offer.bookingLookup
    )?.bookingLookup;
    if (!next) throw new TravelProviderError({ kind: "no-results", provider });
    current = next;
  }

  if (current.tokenKind !== "booking") {
    throw new TravelProviderError({ kind: "unexpected-response", provider });
  }
  const result = parseBookingOptions(await load("booking", current.token));
  if (!result) throw new TravelProviderError({ kind: "no-results", provider });
  return result;
}

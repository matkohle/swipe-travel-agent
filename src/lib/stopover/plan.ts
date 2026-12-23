import { STOPOVER_HUBS } from "@/lib/constants/airportCoordinates";
import { airportDistanceKm } from "@/lib/search/geo";
import type {
  FlightLegRequest,
  Place,
  StopoverOption,
  StopoverRequest,
} from "@/types/travel";

export type StopoverDirection = StopoverOption["direction"];

const MS_PER_DAY = 86_400_000;
/** A stop closer than this to either end is not worth a separate flight. */
const MIN_LEG_KM = 400;
const MIN_LEG_SHARE = 0.12;
const MAX_DETOUR_RATIO = 1.4;
/** Short routes have few hubs exactly on the way, so they may stray this far in total. */
const MIN_DETOUR_ALLOWANCE_KM = 900;
/** Share of the trip we suggest for the stopover, within the user's own limits. */
const STOPOVER_SHARE = 0.2;

/** Hubs of airlines that sell onward flights through their home city worldwide. */
const LARGE_CONNECTING_HUBS = new Set([
  "IST", "DOH", "DXB", "AUH", "SIN", "HKG", "ICN", "BKK", "KUL", "HEL",
  "KEF", "LIS", "MAD", "AMS", "CDG", "FRA", "LHR", "DUB", "JFK", "PTY",
]);
/** Counts as this much less detour when two cities are otherwise similar. */
const CONNECTING_HUB_BONUS = 0.08;

export interface StopoverCandidate {
  place: Place;
  detourPercent: number;
}

export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

/** Splits the nights between the stopover and the destination, which keeps at least one. */
export function splitNights(
  request: Pick<
    StopoverRequest,
    "totalNights" | "minStopoverNights" | "maxStopoverNights"
  >
): { nightsAtStopover: number; nightsAtDestination: number } {
  const { totalNights, minStopoverNights, maxStopoverNights } = request;
  const nightsAtStopover = Math.min(
    totalNights - 1,
    maxStopoverNights,
    Math.max(minStopoverNights, Math.round(totalNights * STOPOVER_SHARE))
  );
  return {
    nightsAtStopover,
    nightsAtDestination: totalNights - nightsAtStopover,
  };
}

/** The three flights and the stopover stay dates for a stop on the way out or back. */
export function planStopoverLegs(
  request: StopoverRequest,
  stopoverIata: string,
  direction: StopoverDirection
): { legs: FlightLegRequest[]; checkIn: string; checkOut: string } {
  const a = request.origin.iata;
  const b = request.destination.iata;
  const { startDate, totalNights } = request;
  const { nightsAtStopover, nightsAtDestination } = splitNights(request);
  const endDate = addDays(startDate, totalNights);
  const leg = (
    originIata: string,
    destinationIata: string,
    date: string
  ): FlightLegRequest => ({ originIata, destinationIata, date });

  if (direction === "outbound") {
    const checkOut = addDays(startDate, nightsAtStopover);
    return {
      legs: [
        leg(a, stopoverIata, startDate),
        leg(stopoverIata, b, checkOut),
        leg(b, a, endDate),
      ],
      checkIn: startDate,
      checkOut,
    };
  }
  const checkIn = addDays(startDate, nightsAtDestination);
  return {
    legs: [
      leg(a, b, startDate),
      leg(b, stopoverIata, checkIn),
      leg(stopoverIata, a, endDate),
    ],
    checkIn,
    checkOut: endDate,
  };
}

/**
 * Picks stopover cities from geography alone, without any API call: hubs that add little
 * distance, are clearly between the two ends, and are spread over different countries.
 */
export function shortlistStopovers(
  originIata: string,
  destinationIata: string,
  limit: number
): StopoverCandidate[] {
  const directKm = airportDistanceKm(originIata, destinationIata);
  if (!directKm) return [];
  const maxRouteKm = Math.max(
    directKm * MAX_DETOUR_RATIO,
    directKm + MIN_DETOUR_ALLOWANCE_KM
  );
  const minLegKm = Math.max(MIN_LEG_KM, directKm * MIN_LEG_SHARE);

  const ranked = STOPOVER_HUBS.flatMap((hub) => {
    const first = airportDistanceKm(originIata, hub.iata);
    const second = airportDistanceKm(hub.iata, destinationIata);
    if (first === undefined || second === undefined) return [];
    if (Math.min(first, second) < minLegKm || first + second > maxRouteKm) {
      return [];
    }
    const detour = (first + second) / directKm - 1;
    const bonus = LARGE_CONNECTING_HUBS.has(hub.iata) ? CONNECTING_HUB_BONUS : 0;
    return [{ hub, detour, score: detour - bonus }];
  }).sort((x, y) => x.score - y.score);

  const countries = new Set<string>();
  const picked: StopoverCandidate[] = [];
  for (const { hub, detour } of ranked) {
    if (picked.length >= limit) break;
    if (countries.has(hub.country)) continue;
    countries.add(hub.country);
    picked.push({
      place: { iata: hub.iata, city: hub.city, country: hub.country },
      detourPercent: Math.max(0, Math.round(detour * 100)),
    });
  }
  return picked;
}

export interface CostInput {
  flightPrice: number;
  baselineFlightPrice?: number;
  stopoverStayPrice?: number;
  /** Price of staying at the destination for the whole trip, as in the direct trip. */
  baselineStayPrice?: number;
  totalNights: number;
  nightsAtStopover: number;
}

/**
 * Compares a stopover trip with the direct trip of the same length. Differences are
 * "stopover minus direct": negative means the stopover trip is cheaper.
 */
export function compareCosts(input: CostInput): {
  flightDifference?: number;
  addedStayCost?: number;
  destinationStaySaved?: number;
  netDifference?: number;
  totalCost: number;
  isFullyPriced: boolean;
} {
  const { flightPrice, baselineFlightPrice, stopoverStayPrice, baselineStayPrice } =
    input;
  const destinationStaySaved =
    baselineStayPrice === undefined
      ? undefined
      : Math.round((baselineStayPrice / input.totalNights) * input.nightsAtStopover);
  const flightDifference =
    baselineFlightPrice === undefined
      ? undefined
      : flightPrice - baselineFlightPrice;
  const netDifference =
    flightDifference === undefined || stopoverStayPrice === undefined
      ? undefined
      : flightDifference + stopoverStayPrice - (destinationStaySaved ?? 0);

  return {
    ...(flightDifference !== undefined ? { flightDifference } : {}),
    ...(stopoverStayPrice !== undefined
      ? { addedStayCost: stopoverStayPrice }
      : {}),
    ...(destinationStaySaved !== undefined ? { destinationStaySaved } : {}),
    ...(netDifference !== undefined ? { netDifference } : {}),
    totalCost:
      flightPrice +
      (stopoverStayPrice ?? 0) +
      (baselineStayPrice ?? 0) -
      (destinationStaySaved ?? 0),
    isFullyPriced:
      stopoverStayPrice !== undefined && baselineStayPrice !== undefined,
  };
}

/** Cheapest whole trip first. Options with an unknown stay price never outrank known ones. */
export function rankOptions<
  T extends Pick<StopoverOption, "totalCost" | "addedStayCost">,
>(options: T[]): T[] {
  return [...options].sort(
    (a, b) =>
      Number(a.addedStayCost === undefined) -
        Number(b.addedStayCost === undefined) || a.totalCost - b.totalCost
  );
}

import { regionOfAirport, type ConcreteRegion } from "@/lib/constants/airports";
import {
  AIRPORT_COORDINATES,
  type AirportCoordinates,
} from "@/lib/constants/airportCoordinates";
import { estimateFromEur, multiplyPrice } from "@/lib/pricing/price";
import { greatCircleKm } from "@/lib/search/geo";
import type {
  Currency,
  FlightSummary,
  Price,
  RegionPreference,
} from "@/types/travel";

/*
 * How a flight is estimated
 *
 * 1. Great-circle distance between the two airports.
 * 2. A distance band gives a typical low and high fare in euros for one adult,
 *    economy, round trip.
 * 3. The departure month moves both ends up (peak) or down (quiet).
 *
 * The bands and factors are our own rough assumptions, not taken from any
 * source, airline or search. They are wide on purpose: real fares also depend
 * on competition, booking time and weekday, which this method does not know.
 * The traveller's budget is deliberately not an input.
 */
export const FLIGHT_ESTIMATE_LABEL = "Estimate from distance and season";

const DISTANCE_BANDS = [
  { maxKm: 700, lowEur: 60, highEur: 220 },
  { maxKm: 1500, lowEur: 70, highEur: 260 },
  { maxKm: 3000, lowEur: 100, highEur: 340 },
  { maxKm: 5000, lowEur: 200, highEur: 520 },
  { maxKm: 8000, lowEur: 380, highEur: 850 },
  { maxKm: 12_000, lowEur: 500, highEur: 1150 },
  { maxKm: Number.POSITIVE_INFINITY, lowEur: 750, highEur: 1800 },
];

const PEAK_MONTHS = new Set([7, 8, 12]);
const QUIET_MONTHS = new Set([1, 2, 11]);

function seasonFactor(date: string): number {
  const month = Number(date.slice(5, 7));
  if (PEAK_MONTHS.has(month)) return 1.25;
  if (QUIET_MONTHS.has(month)) return 0.85;
  return 1;
}

/** Rough middle of each region, used only for airports we have no coordinates for. */
const REGION_CENTERS: Record<ConcreteRegion, AirportCoordinates> = {
  europe: { lat: 48, lon: 10 },
  asia: { lat: 25, lon: 110 },
  "north-america": { lat: 39, lon: -95 },
  "latin-america": { lat: -5, lon: -65 },
  "middle-east-africa": { lat: 15, lon: 30 },
  oceania: { lat: -33, lon: 150 },
};
/** Assumed distance when two places are only known to be in the same region. */
const SAME_REGION_KM = 1600;

export interface FlightRoute {
  originIata: string;
  destinationIata: string;
  /** Helps when the destination airport is not in our list. */
  destinationRegion?: ConcreteRegion;
}

/** Distance of a route, approximated by region for airports we do not know. */
export function routeDistanceKm(route: FlightRoute): number {
  const originIata = route.originIata.trim().toUpperCase();
  const destinationIata = route.destinationIata.trim().toUpperCase();
  const origin = AIRPORT_COORDINATES[originIata];
  const destination = AIRPORT_COORDINATES[destinationIata];
  if (origin && destination) return greatCircleKm(origin, destination);

  const originRegion = regionOfAirport(originIata) ?? "europe";
  const destinationRegion =
    regionOfAirport(destinationIata) ?? route.destinationRegion ?? "europe";
  if (originRegion === destinationRegion) return SAME_REGION_KM;
  return greatCircleKm(
    origin ?? REGION_CENTERS[originRegion],
    destination ?? REGION_CENTERS[destinationRegion]
  );
}

/** Estimated round-trip fare for all travellers together. */
export function estimateFlight(
  params: FlightRoute & {
    departureDate: string;
    travelers: number;
    currency: Currency;
  }
): Price {
  const km = routeDistanceKm(params);
  const band =
    DISTANCE_BANDS.find(({ maxKm }) => km <= maxKm) ??
    DISTANCE_BANDS[DISTANCE_BANDS.length - 1];
  const factor = seasonFactor(params.departureDate);
  const perPerson = estimateFromEur({
    lowEur: band.lowEur * factor,
    highEur: band.highEur * factor,
    currency: params.currency,
    sourceLabel: FLIGHT_ESTIMATE_LABEL,
  });
  return multiplyPrice(perPerson, Math.max(1, params.travelers));
}

/** Hours of flying one way, against the nights that make up for them. */
const LONG_FLIGHTS = [
  { overKm: 10_000, minNights: 8 },
  { overKm: 6000, minNights: 6 },
  { overKm: 4000, minNights: 4 },
];

/** Whether most people would find the flight too long for the stay. Our own rule of thumb. */
export function isFarForStay(route: FlightRoute, nights: number): boolean {
  const km = routeDistanceKm(route);
  const { minNights } = LONG_FLIGHTS.find(({ overKm }) => km > overKm) ?? { minNights: 0 };
  return nights < minNights;
}

/** Beyond this many routes have a stop. */
const LIKELY_STOP_KM = 6000;

/** Time in the air without connections, e.g. "about 2h 30m in the air". */
export function estimateFlightTimeText(route: FlightRoute): string {
  const minutes = Math.round(((routeDistanceKm(route) / 850) * 60 + 30) / 5) * 5;
  if (minutes < 60) return `about ${minutes} minutes in the air`;
  return `about ${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m in the air`;
}

/** The same for the details, where there is room to say what it leaves out. */
export const describeFlightTime = (route: FlightRoute): string =>
  `${estimateFlightTimeText(route)}${
    routeDistanceKm(route) > LIKELY_STOP_KM ? ", plus any stops" : ""
  }`;

/** A flight nobody looked up: only the route and a rough time in the air are known. */
export function describeOpenFlight(
  flight: FlightSummary,
  region: RegionPreference
): FlightSummary {
  const { originIata, destinationIata, departureDate, returnDate } = flight;
  const route: FlightRoute = {
    originIata,
    destinationIata,
    ...(region !== "anywhere" ? { destinationRegion: region } : {}),
  };
  return {
    airline: "Airline open",
    routeSummary: `${originIata} → ${destinationIata}`,
    durationText: describeFlightTime(route),
    originIata,
    destinationIata,
    departureDate,
    returnDate,
    isLivePrice: false,
    price: flight.price,
    bookingLinks: flight.bookingLinks,
  };
}

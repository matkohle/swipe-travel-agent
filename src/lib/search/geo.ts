import {
  AIRPORT_COORDINATES,
  type AirportCoordinates,
} from "@/lib/constants/airportCoordinates";

const EARTH_RADIUS_KM = 6371;
const CRUISE_KMH = 850;
/** Room for one connection plus taxi, climb and an indirect routing. */
const CONNECTION_ALLOWANCE_MINUTES = 360;
export const BASE_MAX_FLIGHT_MINUTES = 960;

export function greatCircleKm(
  a: AirportCoordinates,
  b: AirportCoordinates
): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance between two airports, or undefined if either is not in our list. */
export function airportDistanceKm(
  originIata: string,
  destinationIata: string
): number | undefined {
  const a = AIRPORT_COORDINATES[originIata.trim().toUpperCase()];
  const b = AIRPORT_COORDINATES[destinationIata.trim().toUpperCase()];
  return a && b ? greatCircleKm(a, b) : undefined;
}

/**
 * Longest one-way journey we accept: 16 hours, or more on routes where even
 * a sensible one-stop connection takes longer (e.g. Zurich to Sydney).
 */
export function maxReasonableFlightMinutes(
  originIata: string,
  destinationIata: string
): number {
  const km = airportDistanceKm(originIata, destinationIata);
  if (km === undefined) return BASE_MAX_FLIGHT_MINUTES;
  return Math.max(
    BASE_MAX_FLIGHT_MINUTES,
    Math.round((km / CRUISE_KMH) * 60 + CONNECTION_ALLOWANCE_MINUTES)
  );
}

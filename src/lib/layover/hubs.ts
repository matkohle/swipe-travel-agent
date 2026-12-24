import { STOPOVER_HUBS } from "@/lib/constants/airportCoordinates";
import { airportDistanceKm } from "@/lib/search/geo";
import type { Place } from "@/types/travel";

const MS_PER_DAY = 86_400_000;
/** A stop closer than this to either end is not worth a separate flight. */
const MIN_LEG_KM = 400;
const MIN_LEG_SHARE = 0.12;
const MAX_DETOUR_RATIO = 1.4;
/** Short routes have few hubs exactly on the way, so they may stray this far in total. */
const MIN_DETOUR_ALLOWANCE_KM = 900;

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

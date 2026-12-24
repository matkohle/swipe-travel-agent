import { destinationByIata } from "@/data/destinations";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";

import type { TripKind } from "@/types/travel";

/*
 * Whether the sea is usually warm enough to swim. For places in our catalogue
 * the months are listed with the place. For others (e.g. suggested by an AI
 * model) this is a rough rule from latitude and month, not weather data: the
 * tropics all year, the subtropics except in deep winter, elsewhere May to October.
 */
export function isBeachSeason(iata: string, date: string): boolean | undefined {
  const month = Number(date.slice(5, 7));
  const listed = destinationByIata(iata)?.swimMonths;
  if (listed) return listed.includes(month);

  const place = AIRPORT_COORDINATES[iata.trim().toUpperCase()];
  if (!place) return undefined;
  // South of the equator the seasons are half a year apart.
  const northernMonth = place.lat >= 0 ? month : ((month + 5) % 12) + 1;
  const latitude = Math.abs(place.lat);
  if (latitude < 24) return true;
  if (latitude < 31) return northernMonth >= 4 && northernMonth <= 11;
  return northernMonth >= 5 && northernMonth <= 10;
}

const SEASIDE_KINDS: TripKind[] = ["beach", "party", "relaxing"];

/**
 * A seaside place in the cold months, for someone who only wants what its summer
 * offers. A city by the sea keeps its nightlife all year and does not count.
 */
export function isOutOfSeason(iata: string, date: string, wished: TripKind[]): boolean {
  const place = destinationByIata(iata);
  if (!place?.kinds.includes("beach") || place.kinds.includes("city")) return false;
  const matches = wished.filter((kind) => place.kinds.includes(kind));
  return (
    matches.length > 0 &&
    matches.every((kind) => SEASIDE_KINDS.includes(kind)) &&
    isBeachSeason(iata, date) === false &&
    !place.bestMonths.includes(Number(date.slice(5, 7)))
  );
}

/** Whether the sea is usually too rough for a beach trip, where the catalogue says so. */
export const hasRoughSea = (iata: string, date: string): boolean =>
  destinationByIata(iata)?.roughMonths?.includes(Number(date.slice(5, 7))) ?? false;

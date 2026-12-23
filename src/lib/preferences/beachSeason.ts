import { destinationByIata } from "@/data/destinations";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";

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

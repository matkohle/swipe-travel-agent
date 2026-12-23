import { countryCodeByName } from "@/data/countries";
import { destinationByIata } from "@/data/destinations";
import type { BeenThere } from "@/lib/preferences/storage";
import type { ItineraryCard } from "@/types/travel";

type Place = Pick<ItineraryCard, "destinationCity" | "destinationCountry" | "destinationIata">;

/** The countries a search has to leave out. */
export const countriesToSkip = ({ countries, onlyNew }: BeenThere): string[] =>
  onlyNew ? countries : [];

/**
 * A city that is its own entry in the list, like Hong Kong or Singapore, counts
 * as that entry. Otherwise the country does, and for a country name we cannot
 * read, the one our catalogue has for the airport.
 */
export function countryCodeOfTrip(place: Place): string | undefined {
  const known = destinationByIata(place.destinationIata);
  return (
    countryCodeByName(place.destinationCity) ??
    countryCodeByName(place.destinationCountry) ??
    (known && countryCodeByName(known.country))
  );
}

/** A trip to a place we cannot name is kept. */
export function leaveOutCountries<T extends Place>(trips: T[], skipped: string[]): T[] {
  if (skipped.length === 0) return trips;
  const skip = new Set(skipped);
  return trips.filter((trip) => !skip.has(countryCodeOfTrip(trip) ?? ""));
}

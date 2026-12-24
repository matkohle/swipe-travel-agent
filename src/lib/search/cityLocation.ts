import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { createSharedCache } from "@/lib/search/open/cache";
import { greatCircleKm } from "@/lib/search/geo";

export interface CityLocation {
  lat: number;
  lon: number;
}

const TIMEOUT_MS = 3500;
/** A match farther from the airport than this is another place with the same name. */
const MAX_KM_FROM_AIRPORT = 250;
const cache = createSharedCache<CityLocation | null>();

/** The middle of a city, from Open-Meteo's free geocoding. Null if it is not certain. */
export async function locateCity(
  city: string,
  country: string,
  iata?: string
): Promise<CityLocation | null> {
  // "Split & Hvar" is looked up as its first place.
  const name = city.split(/ & | and |, /)[0].trim();
  if (!name) return null;
  try {
    return await cache.get(`${name}|${country}|${iata ?? ""}`.toLowerCase(), async () => {
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=en&format=json`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) }
      );
      if (!response.ok) throw new Error("geocoding failed");
      const { results = [] } = (await response.json()) as {
        results?: Array<{ latitude: number; longitude: number; country?: string }>;
      };
      const airport = iata ? AIRPORT_COORDINATES[iata.toUpperCase()] : undefined;
      const places = results.map((r) => ({
        lat: r.latitude,
        lon: r.longitude,
        isInCountry:
          !!r.country && r.country.toLowerCase().includes(country.trim().toLowerCase()),
      }));
      const match = airport
        ? places.find((place) => greatCircleKm(place, airport) <= MAX_KM_FROM_AIRPORT)
        : places.find((place) => place.isInCountry);
      return match ? { lat: match.lat, lon: match.lon } : null;
    });
  } catch {
    return null;
  }
}

import { countryCodeByName } from "@/data/countries";
import { destinationByName } from "@/data/destinations";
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
const USUAL_KM_FROM_AIRPORT = 90;
const cache = createSharedCache<CityLocation | null>();

interface Match extends CityLocation {
  /** False for islands, regions and mountains, whose middle can be far from any hotel. */
  isTown: boolean;
  km: number;
}

interface GeocoderResult {
  latitude: number;
  longitude: number;
  country?: string;
  feature_code?: string;
}

async function askGeocoder(name: string, filter = ""): Promise<GeocoderResult[] | undefined> {
  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=20&language=en&format=json${filter}`,
    { signal: AbortSignal.timeout(TIMEOUT_MS) }
  );
  if (!response.ok) throw new Error("geocoding failed");
  return ((await response.json()) as { results?: GeocoderResult[] }).results;
}

async function findNear(
  name: string,
  country: string,
  iata: string | undefined
): Promise<Match | null> {
  const code = countryCodeByName(country);
  // A few places, such as Hong Kong, are listed under another country.
  const results =
    (code && (await askGeocoder(name, `&countryCode=${code}`))) || (await askGeocoder(name)) || [];
  const airport = iata ? AIRPORT_COORDINATES[iata.toUpperCase()] : undefined;
  const wanted = country.trim().toLowerCase();
  const matches = results
    .map((r) => ({
      lat: r.latitude,
      lon: r.longitude,
      isTown: r.feature_code?.startsWith("PPL") ?? false,
      country: r.country?.toLowerCase() ?? "",
      km: airport ? greatCircleKm({ lat: r.latitude, lon: r.longitude }, airport) : 0,
    }))
    .filter((place) =>
      airport
        ? place.km <= MAX_KM_FROM_AIRPORT
        : place.country.includes(wanted)
    );
  const match = matches.find(({ isTown }) => isTown) ?? matches[0];
  return match
    ? { lat: match.lat, lon: match.lon, isTown: match.isTown, km: match.km }
    : null;
}

/**
 * Where to look for hotels, from Open-Meteo's free geocoding: the middle of the town,
 * or for an island the area Drift suggests staying in. Null if it is not certain.
 */
export async function locateCity(
  city: string,
  country: string,
  iata?: string,
  area?: string
): Promise<CityLocation | null> {
  // "Split & Hvar" is looked up as its first place.
  const name = city.split(/ & | and |, /)[0].trim();
  if (!name) return null;
  try {
    return await cache.get(
      `${name}|${country}|${iata ?? ""}|${area ?? ""}`.toLowerCase(),
      async () => {
        let found = await findNear(name, country, iata);
        if (!found || found.km > USUAL_KM_FROM_AIRPORT) {
          // The place may be listed under another name, such as Donostia.
          for (const alias of destinationByName(city)?.aliases ?? []) {
            const other = await findNear(alias, country, iata);
            if (other && other.km < (found?.km ?? Infinity)) found = other;
          }
        }
        if (found?.isTown || !area) return found;
        const areaName = area.split(/ near | or |, | \/ /)[0].trim();
        const suggested = areaName ? await findNear(areaName, country, iata) : null;
        return suggested?.isTown ? suggested : (found ?? suggested);
      }
    );
  } catch {
    return null;
  }
}

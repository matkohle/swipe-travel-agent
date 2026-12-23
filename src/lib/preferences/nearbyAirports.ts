import { AIRPORTS, type AirportOption } from "@/lib/constants/airports";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { greatCircleKm } from "@/lib/search/geo";

/** Used when the time zone names a city that is not in the airport list. */
const COUNTRY_HUBS: Record<string, string> = {
  Kiev: "WAW",
  Kyiv: "WAW",
  Budapest: "VIE",
  Bratislava: "VIE",
  Zagreb: "LJU",
  Belgrade: "SPU",
  Luxembourg: "BRU",
  Helsinki: "ARN",
  Kolkata: "DEL",
  Calcutta: "DEL",
  Sao_Paulo: "GIG",
  Denver: "ORD",
  Phoenix: "LAX",
  Johannesburg: "CPT",
};

/**
 * The airports to offer first, guessed on the device from the time zone setting:
 * same country before others, then by distance. Only the order is a guess; the
 * person always picks. Falls back to the list's own order.
 */
export function nearbyAirports(timeZone: string, count: number): AirportOption[] {
  const zoneCity = timeZone.split("/").pop() ?? "";
  const cityName = zoneCity.replaceAll("_", " ");
  const home =
    AIRPORTS.find((airport) => airport.city.startsWith(cityName) && cityName) ??
    AIRPORTS.find((airport) => airport.iata === COUNTRY_HUBS[zoneCity]);
  const homePoint = home && AIRPORT_COORDINATES[home.iata];
  if (!homePoint) return AIRPORTS.slice(0, count);

  const distance = (airport: AirportOption) => {
    const point = AIRPORT_COORDINATES[airport.iata];
    const km = point ? greatCircleKm(homePoint, point) : 20_000;
    return airport.country === home.country ? km : km + 20_000;
  };
  return [...AIRPORTS].sort((a, b) => distance(a) - distance(b)).slice(0, count);
}

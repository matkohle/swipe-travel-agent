import { airportDistanceKm } from "@/lib/search/geo";
import {
  optimizeStopover,
  type StopoverPriceSource,
} from "@/lib/stopover/optimizer";
import {
  CURRENCY_RATES_FROM_EUR,
  type Currency,
  type StopoverRequest,
  type StopoverResponse,
} from "@/types/travel";

/** Stable pseudo-random number from 0 to 1, so a demo search always gives the same result. */
function variation(seed: string): number {
  let hash = 2166136261;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

const inCurrency = (eur: number, currency: Currency) =>
  Math.round(eur * CURRENCY_RATES_FROM_EUR[currency]);

/** Invented but plausible prices based on distance. Never mixed with live ones. */
export const demoPriceSource: StopoverPriceSource = {
  kind: "demo",
  callLimit: 0,
  callsLeft: () => Number.POSITIVE_INFINITY,
  callsUsed: () => 0,
  issues: () => [],
  async flight(search) {
    const legPrices = search.legs.map((leg) => {
      const km =
        airportDistanceKm(leg.originIata, leg.destinationIata) ?? 2000;
      const pair = [leg.originIata, leg.destinationIata].sort().join("");
      return (45 + km * 0.052) * (0.7 + variation(pair) * 0.6);
    });
    const oneWaySum = legPrices.reduce((total, price) => total + price, 0);
    const bundle = { "one-way": 1, "round-trip": 0.92, "multi-city": 0.88 };
    const [first] = search.legs;
    const km = airportDistanceKm(first.originIata, first.destinationIata) ?? 2000;
    const minutes = Math.round((km / 850) * 60 + 45);
    return {
      price:
        inCurrency(oneWaySum * bundle[search.tripType], search.currency) *
        search.travelers,
      airline: "Demo airline",
      stops: 0,
      durationText: `${Math.floor(minutes / 60)}h ${minutes % 60}m`,
    };
  },
  async stay(search) {
    const nightly = 48 + variation(`${search.city}|${search.country}`) * 85;
    return {
      name: `Demo hotel in ${search.city}`,
      totalPrice: inCurrency(nightly * search.nights, search.currency),
      nights: search.nights,
    };
  },
};

export function generateDemoStopovers(
  request: StopoverRequest
): Promise<StopoverResponse> {
  return optimizeStopover(request, demoPriceSource);
}

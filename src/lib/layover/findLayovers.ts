import {
  airlinesOf,
  layoversOf,
  type KiwiFlight,
  type KiwiSearch,
} from "@/lib/search/open/kiwi";
import { maxReasonableFlightMinutes } from "@/lib/search/geo";
import { AIRPORTS } from "@/lib/constants/airports";
import { STOPOVER_HUBS } from "@/lib/constants/airportCoordinates";
import { addDays, shortlistStopovers } from "@/lib/layover/hubs";
import type {
  LayoverOption,
  LayoverRequest,
  LayoverResponse,
  LayoverTicket,
} from "@/lib/layover/types";
import type { Place } from "@/types/travel";

/** Shorter than this is a connection, not a visit. */
const MIN_STOP_HOURS = 20;
const CITIES_TO_PRICE = 6;
const HOURS_PER_DAY = 24;
/** Cities without an answer by then are listed as not priced. */
const DEADLINE_MS = 45_000;

function beforeDeadline<T>(deadline: number, tasks: Array<Promise<T>>): Promise<T[]> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("too late")), deadline - Date.now());
  });
  return Promise.race([Promise.all(tasks), late]).finally(() => clearTimeout(timer));
}

type Search = (search: KiwiSearch) => Promise<KiwiFlight[]>;

const hoursBetween = (arrival: string, departure: string) =>
  Math.round((Date.parse(`${departure}Z`) - Date.parse(`${arrival}Z`)) / 360_000) / 10;

function toTicket({ price, bookingUrl, outbound }: KiwiFlight): LayoverTicket {
  return {
    price: Math.round(price),
    bookingUrl,
    flights: [
      {
        from: outbound.segments[0].from,
        to: outbound.segments.at(-1)!.to,
        departure: outbound.departureTime,
        arrival: outbound.arrivalTime,
        airline: airlinesOf(outbound),
        stops: outbound.stops,
        via: outbound.route.slice(1, -1),
        durationMinutes: Math.round(outbound.durationSeconds / 60),
      },
    ],
  };
}

function findPlace(iata: string, city: string, country: string): Place {
  const known = [...STOPOVER_HUBS, ...AIRPORTS].find((airport) => airport.iata === iata);
  return {
    iata,
    city: known?.city ?? city,
    country: known?.country ?? country,
  };
}

/** One ticket that already contains a stop of the wished length. */
function splitLongStop(flight: KiwiFlight, maxHours: number) {
  const stops = layoversOf(flight.outbound).filter(
    ({ hours }) => hours >= MIN_STOP_HOURS && hours <= maxHours
  );
  return stops.length === 1 && stops[0].country ? stops[0] : null;
}

/**
 * Finds stops on the way from A to B, each compared with the cheapest way that has
 * none. Looks first at the cities where the cheapest flights change planes anyway,
 * because the same flights on other days turn a wait into a visit. Then at large
 * airports that lie on the way.
 */
export async function findLayovers(
  request: LayoverRequest,
  search: Search
): Promise<LayoverResponse | null> {
  const { origin, destination, earliest, latest, maxStopDays } = request;
  const party = { travelers: request.travelers, currency: request.currency };
  const maxHours = maxStopDays * HOURS_PER_DAY;

  const deadline = Date.now() + DEADLINE_MS;
  const through = await search({
    ...party,
    from: origin.iata,
    to: destination.iata,
    departure: earliest,
    latestDeparture: latest,
  });
  const arrivesInTime = (flight: KiwiFlight) =>
    flight.outbound.arrivalTime.slice(0, 10) <= latest;
  const usable = through.filter(arrivesInTime);
  const baseline = usable.find((flight) => !splitLongStop(flight, Infinity));
  if (!baseline) return null;

  // Where the cheapest flights change planes, in order of price.
  const changes = new Map<string, { place: Place; waitHours: number }>();
  for (const flight of usable) {
    for (const stop of layoversOf(flight.outbound)) {
      if (!changes.has(stop.iata) && stop.country && stop.hours < MIN_STOP_HOURS) {
        changes.set(stop.iata, {
          place: findPlace(stop.iata, stop.city, stop.country),
          waitHours: stop.hours,
        });
      }
    }
  }
  const cities = new Map<string, Place>();
  const onTheWay = shortlistStopovers(origin.iata, destination.iata, CITIES_TO_PRICE);
  const fromFlights = [...changes.values()].slice(0, CITIES_TO_PRICE / 2);
  const wished = request.wishedStop ? [{ place: request.wishedStop }] : [];
  for (const { place } of [...wished, ...fromFlights, ...onTheWay]) {
    if (cities.size < CITIES_TO_PRICE) cities.set(place.iata, cities.get(place.iata) ?? place);
  }

  const unpriced: string[] = [];
  const reasonable = (flight: KiwiFlight, from: string, to: string) =>
    flight.outbound.durationSeconds / 60 <= maxReasonableFlightMinutes(from, to);

  const separate = await Promise.all(
    [...cities.values()].map(async (stop): Promise<LayoverOption | null> => {
      const lastDeparture = addDays(latest, -1);
      try {
        const [there, onward] = await beforeDeadline(deadline, [
          search({
            ...party,
            from: origin.iata,
            to: stop.iata,
            departure: earliest,
            latestDeparture: lastDeparture,
          }),
          search({
            ...party,
            from: stop.iata,
            to: destination.iata,
            departure: addDays(earliest, 1),
            latestDeparture: latest,
          }),
        ]);
        let best: LayoverOption | null = null;
        for (const first of there) {
          if (!reasonable(first, origin.iata, stop.iata)) continue;
          for (const second of onward) {
            if (!arrivesInTime(second)) continue;
            if (!reasonable(second, stop.iata, destination.iata)) continue;
            const hours = hoursBetween(
              first.outbound.arrivalTime,
              second.outbound.departureTime
            );
            if (hours < MIN_STOP_HOURS || hours > maxHours) continue;
            const price = Math.round(first.price) + Math.round(second.price);
            if (best && best.price <= price) continue;
            best = {
              stop,
              hours,
              tickets: [toTicket(first), toTicket(second)],
              price,
              extraCost: price - Math.round(baseline.price),
            };
          }
        }
        if (!best) unpriced.push(stop.city);
        return best;
      } catch {
        unpriced.push(stop.city);
        return null;
      }
    })
  );

  const single = usable.flatMap((flight): LayoverOption[] => {
    const stop = splitLongStop(flight, maxHours);
    return stop
      ? [
          {
            stop: findPlace(stop.iata, stop.city, stop.country),
            hours: stop.hours,
            tickets: [toTicket(flight)],
            price: Math.round(flight.price),
            extraCost: Math.round(flight.price) - Math.round(baseline.price),
          },
        ]
      : [];
  });

  // One entry per city. At the same price a single ticket wins, as it carries less risk.
  const byCity = new Map<string, LayoverOption>();
  for (const option of [...single, ...separate.filter((o) => o !== null)].sort(
    (a, b) => a.price - b.price || a.tickets.length - b.tickets.length
  )) {
    if (byCity.has(option.stop.iata)) continue;
    const wait = changes.get(option.stop.iata)?.waitHours;
    byCity.set(option.stop.iata, {
      ...option,
      ...(wait ? { usualWaitHours: wait } : {}),
    });
  }

  return {
    request,
    baseline: toTicket(baseline),
    options: [...byCity.values()],
    checkedAt: new Date().toISOString(),
    unpriced: unpriced.filter(
      (city) => ![...byCity.values()].some((option) => option.stop.city === city)
    ),
  };
}

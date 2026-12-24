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
import { MAX_CHOICES } from "@/lib/layover/types";
import type {
  LayoverChoice,
  LayoverOption,
  LayoverRequest,
  LayoverResponse,
  LayoverTicket,
} from "@/lib/layover/types";
import type { Place } from "@/types/travel";

/** Shorter than this is a connection, not a visit. */
const MIN_STOP_HOURS = 20;
const CITIES_TO_PRICE = 8;
const CITIES_FROM_FLIGHTS = 4;
/** Outbound flights for which a matching onward flight is looked up on its own. */
const DAYS_TO_LOOK_CLOSER = 2;
const HOURS_PER_DAY = 24;
/** Cities without an answer by then are listed as not priced. */
const DEADLINE_MS = 90_000;
/** Results appear one by one, so a stubborn search may take longer here than elsewhere. */
const PATIENCE_MS = 45_000;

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

/** The cheapest way for each length of stay, in whole days, the cheapest first. */
function distinctLengths(choices: LayoverChoice[]): LayoverChoice[] {
  const byDays = new Map<number, LayoverChoice>();
  // At the same price a single ticket wins, as it carries less risk.
  for (const choice of [...choices].sort(
    (a, b) => a.price - b.price || a.tickets.length - b.tickets.length
  )) {
    const days = Math.round(choice.hours / HOURS_PER_DAY);
    if (!byDays.has(days)) byDays.set(days, choice);
  }
  return [...byDays.values()].slice(0, MAX_CHOICES);
}

/**
 * Finds stops on the way from A to B, each compared with the cheapest way that has
 * none. Looks first at the cities where the cheapest flights change planes anyway,
 * because the same flights on other days turn a wait into a visit. Then at large
 * airports that lie on the way.
 */
export async function findLayovers(
  request: LayoverRequest,
  search: Search,
  /** Called whenever another city is known, so that nobody has to wait for the last one. */
  onProgress: (soFar: LayoverResponse) => void = () => {}
): Promise<LayoverResponse | null> {
  const { origin, destination, earliest, latest, maxStopDays } = request;
  const party = {
    travelers: request.travelers,
    currency: request.currency,
    patienceMs: PATIENCE_MS,
  };
  const maxHours = maxStopDays * HOURS_PER_DAY;

  const deadline = Date.now() + DEADLINE_MS;
  const waitForThrough = search({
    ...party,
    // Every stop is compared with this price, so it gets all the time there is.
    patienceMs: DEADLINE_MS,
    from: origin.iata,
    to: destination.iata,
    departure: earliest,
    latestDeparture: latest,
  });

  const asked = new Map<string, Promise<KiwiFlight[][]>>();
  /** Flights to a stop and on from there. */
  const legsOf = (stop: Place): Promise<KiwiFlight[][]> => {
    const known = asked.get(stop.iata);
    if (known) return known;
    const legs = beforeDeadline(deadline, [
      search({
        ...party,
        from: origin.iata,
        to: stop.iata,
        departure: earliest,
        latestDeparture: addDays(latest, -1),
      }),
      search({
        ...party,
        from: stop.iata,
        to: destination.iata,
        departure: addDays(earliest, 1),
        latestDeparture: latest,
      }),
    ]);
    // It may fail before anybody waits for it.
    legs.catch(() => {});
    asked.set(stop.iata, legs);
    return legs;
  };
  const wished = request.wishedStop ? [{ place: request.wishedStop }] : [];
  const onTheWay = shortlistStopovers(origin.iata, destination.iata, CITIES_TO_PRICE);
  // These are part of the comparison whatever the direct flights look like.
  const certainCount = CITIES_TO_PRICE - CITIES_FROM_FLIGHTS - wished.length;
  for (const { place } of [...wished, ...onTheWay.slice(0, certainCount)]) void legsOf(place);

  const through = await waitForThrough;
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
  const fromFlights = [...changes.values()].slice(0, CITIES_FROM_FLIGHTS);
  for (const { place } of [...wished, ...fromFlights, ...onTheWay]) {
    if (cities.size < CITIES_TO_PRICE) cities.set(place.iata, cities.get(place.iata) ?? place);
  }

  const reasonable = (flight: KiwiFlight, from: string, to: string) =>
    flight.outbound.durationSeconds / 60 <= maxReasonableFlightMinutes(from, to);
  const basePrice = Math.round(baseline.price);

  const pair = (there: KiwiFlight[], onward: KiwiFlight[], stop: Place): LayoverChoice[] =>
    there
      .filter((first) => reasonable(first, origin.iata, stop.iata))
      .flatMap((first) =>
        onward.flatMap((second): LayoverChoice[] => {
          const hours = hoursBetween(
            first.outbound.arrivalTime,
            second.outbound.departureTime
          );
          const isUseful =
            hours >= MIN_STOP_HOURS &&
            hours <= maxHours &&
            arrivesInTime(second) &&
            reasonable(second, stop.iata, destination.iata);
          if (!isUseful) return [];
          const price = Math.round(first.price) + Math.round(second.price);
          return [
            {
              hours,
              tickets: [toTicket(first), toTicket(second)],
              price,
              extraCost: price - basePrice,
            },
          ];
        })
      );

  const priceCity = async (stop: Place): Promise<LayoverChoice[]> => {
    const [there, onward] = await legsOf(stop);
    const found = pair(there, onward, stop);
    if (distinctLengths(found).length > 1) return found;
    // Only the cheapest flights come back, and those may all be on days that do not go
    // together. So ask again for the days right after the cheapest first flights.
    const days = new Map<string, KiwiFlight>();
    for (const first of there) {
      const day = first.outbound.arrivalTime.slice(0, 10);
      if (days.size < DAYS_TO_LOOK_CLOSER && !days.has(day) && addDays(day, 1) <= latest) {
        days.set(day, first);
      }
    }
    const closer = await beforeDeadline(
      deadline,
      [...days.keys()].map((day) => {
        const last = addDays(day, maxStopDays);
        return search({
          ...party,
          from: stop.iata,
          to: destination.iata,
          departure: addDays(day, 1),
          latestDeparture: last < latest ? last : latest,
        }).catch((): KiwiFlight[] => []);
      })
    ).catch((): KiwiFlight[][] => []);
    return [...found, ...pair(there, closer.flat(), stop)];
  };

  const byCity = new Map<string, { stop: Place; choices: LayoverChoice[] }>();
  const add = (stop: Place, choices: LayoverChoice[]) => {
    const known = byCity.get(stop.iata);
    byCity.set(stop.iata, { stop, choices: [...(known?.choices ?? []), ...choices] });
  };
  for (const flight of usable) {
    const stop = splitLongStop(flight, maxHours);
    if (!stop) continue;
    const price = Math.round(flight.price);
    add(findPlace(stop.iata, stop.city, stop.country), [
      { hours: stop.hours, tickets: [toTicket(flight)], price, extraCost: price - basePrice },
    ]);
  }

  const summarize = (): LayoverResponse => {
    // A city with two airports is one entry, with the cheaper airport first.
    const byName = new Map<string, LayoverOption>();
    for (const { stop, choices } of byCity.values()) {
      const best = distinctLengths(choices);
      const known = byName.get(stop.city);
      if (best.length === 0 || (known && known.choices[0].price <= best[0].price)) continue;
      const wait = changes.get(stop.iata)?.waitHours;
      byName.set(stop.city, { stop, choices: best, ...(wait ? { usualWaitHours: wait } : {}) });
    }
    return {
      request,
      baseline: toTicket(baseline),
      options: [...byName.values()].sort((a, b) => a.choices[0].price - b.choices[0].price),
      checkedAt: new Date().toISOString(),
      unpriced: [...byCity.values()]
        .map(({ stop }) => stop)
        .filter(
          (stop, index, stops) =>
            !byName.has(stop.city) && stops.findIndex(({ city }) => city === stop.city) === index
        ),
    };
  };
  onProgress(summarize());
  await Promise.all(
    [...cities.values()].map(async (stop) => {
      add(stop, await priceCity(stop).catch(() => []));
      onProgress(summarize());
    })
  );
  return summarize();
}

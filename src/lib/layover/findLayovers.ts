import {
  airlinesOf,
  layoversOf,
  type KiwiFlight,
  type KiwiSearch,
} from "@/lib/search/open/kiwi";
import { airportDistanceKm, maxReasonableFlightMinutes } from "@/lib/search/geo";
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
const CITIES_ON_THE_WAY = 8;
/** Further cities, where the cheapest flights change planes. */
const CITIES_FROM_FLIGHTS = 4;
/** One search finds the cheapest flight to every city. Several periods give several days. */
const PERIODS = 3;
/** One search finds only the cheapest flights, so a near city would hide many others. */
const CITIES_PER_ONWARD_SEARCH = 2;
/** Arrival days for which a matching onward flight is looked up on its own. */
const DAYS_TO_LOOK_CLOSER = 2;
/** Airports closer together than this serve the same city. */
const SAME_CITY_KM = 90;
const HOURS_PER_DAY = 24;
/** Cities without an answer by then are listed as not priced. */
const DEADLINE_MS = 90_000;
/** Results appear one by one, so a stubborn search may take longer here than elsewhere. */
const PATIENCE_MS = 78_000;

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

const listOf = (places: Place[]) => places.map(({ iata }) => iata).join(",");

const plain = (name = "") =>
  name.normalize("NFD").replace(/[^a-z ]/gi, "").trim().toLowerCase();

/** Which of the cities an airport belongs to. Kiwi.com may answer with another one nearby. */
function cityOf(iata: string, name: string | undefined, places: Place[]): Place | undefined {
  return (
    places.find((place) => place.iata === iata) ??
    places.find((place) => plain(place.city) === plain(name)) ??
    places.find((place) => (airportDistanceKm(place.iata, iata) ?? Infinity) < SAME_CITY_KM) ??
    (places.length === 1 ? places[0] : undefined)
  );
}

/** Splits the days from `first` to `last` into parts of about the same length. */
function periodsOf(first: string, last: string): Array<[string, string]> {
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  const count = Math.min(PERIODS, days.length);
  return Array.from({ length: count }, (_, index) => [
    days[Math.floor((index * days.length) / count)],
    days[Math.floor(((index + 1) * days.length) / count) - 1],
  ]);
}

/**
 * Finds stops on the way from A to B, each compared with the cheapest way that has none:
 * large airports that lie on the way, and cities where the cheapest flights change planes
 * anyway, because the same flights on other days turn a wait into a visit.
 *
 * Kiwi.com often refuses to answer, so many cities share one search and every answer is
 * used as soon as it is there, whichever comes first.
 */
export async function findLayovers(
  request: LayoverRequest,
  search: Search,
  /** Called whenever something new is known, so that nobody has to wait for the last city. */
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

  const cities = new Map<string, Place>();
  /** Flights per city, to it and on from it. */
  const there = new Map<string, KiwiFlight[]>();
  const onward = new Map<string, KiwiFlight[]>();
  /** Where the cheapest flights change planes, in order of price. */
  const changes = new Map<string, { place: Place; waitHours: number }>();
  /** One ticket with a long stop. */
  const single: Array<{ stop: Place; choice: Omit<LayoverChoice, "extraCost"> }> = [];
  /** The cheapest way without a stop. Nothing can be compared before it is known. */
  const known: { baseline?: KiwiFlight } = {};

  const arrivesInTime = (flight: KiwiFlight) =>
    flight.outbound.arrivalTime.slice(0, 10) <= latest;
  const reasonable = (flight: KiwiFlight, from: string, to: string) =>
    flight.outbound.durationSeconds / 60 <= maxReasonableFlightMinutes(from, to);

  const choicesFor = (stop: Place): LayoverChoice[] => {
    const basePrice = Math.round(known.baseline?.price ?? 0);
    const withExtra = (choice: Omit<LayoverChoice, "extraCost">): LayoverChoice => ({
      ...choice,
      extraCost: choice.price - basePrice,
    });
    const second = (onward.get(stop.iata) ?? []).filter(
      (flight) => arrivesInTime(flight) && reasonable(flight, stop.iata, destination.iata)
    );
    const pairs = (there.get(stop.iata) ?? [])
      .filter((flight) => reasonable(flight, origin.iata, stop.iata))
      .flatMap((first) =>
        second.flatMap((next) => {
          const hours = hoursBetween(first.outbound.arrivalTime, next.outbound.departureTime);
          if (hours < MIN_STOP_HOURS || hours > maxHours) return [];
          return [
            withExtra({
              hours,
              tickets: [toTicket(first), toTicket(next)],
              price: Math.round(first.price) + Math.round(next.price),
            }),
          ];
        })
      );
    const own = single
      .filter((entry) => entry.stop.iata === stop.iata)
      .map(({ choice }) => withExtra(choice));
    return distinctLengths([...own, ...pairs]);
  };

  const summarize = (through: KiwiFlight): LayoverResponse => {
    // A city with two airports is one entry, with the cheaper airport first.
    const byName = new Map<string, LayoverOption>();
    for (const stop of cities.values()) {
      const choices = choicesFor(stop);
      const other = byName.get(stop.city);
      if (choices.length === 0 || (other && other.choices[0].price <= choices[0].price)) continue;
      const wait = [...changes.values()].find(({ place }) => place.city === stop.city)?.waitHours;
      byName.set(stop.city, { stop, choices, ...(wait ? { usualWaitHours: wait } : {}) });
    }
    return {
      request,
      baseline: toTicket(through),
      options: [...byName.values()].sort((a, b) => a.choices[0].price - b.choices[0].price),
      checkedAt: new Date().toISOString(),
      unpriced: [...cities.values()].filter(
        (stop, index, stops) =>
          !byName.has(stop.city) && stops.findIndex(({ city }) => city === stop.city) === index
      ),
    };
  };
  const report = () => {
    if (known.baseline) onProgress(summarize(known.baseline));
  };

  /** Looks up flights and sorts them by city. A search without an answer adds nothing. */
  const collect = async (
    flightsByCity: Map<string, KiwiFlight[]>,
    places: Place[],
    route: Pick<KiwiSearch, "from" | "to" | "departure" | "latestDeparture" | "onePerCity">
  ) => {
    const [flights] = await beforeDeadline(deadline, [search({ ...party, ...route })]).catch(
      (): KiwiFlight[][] => [[]]
    );
    for (const flight of flights) {
      const { segments } = flight.outbound;
      const stop =
        flightsByCity === there
          ? cityOf(segments.at(-1)!.to, segments.at(-1)!.toCity, places)
          : cityOf(segments[0].from, segments[0].fromCity, places);
      if (stop) flightsByCity.set(stop.iata, [...(flightsByCity.get(stop.iata) ?? []), flight]);
    }
    report();
  };

  /**
   * Only the cheapest flights come back, and those may all be on days that do not go
   * together. So this asks again for the days right after the cheapest first flights.
   */
  const lookCloser = async (stop: Place) => {
    const count = choicesFor(stop).length;
    if (count > 1) return;
    const arrivals = [...(there.get(stop.iata) ?? [])]
      .sort((a, b) => a.price - b.price)
      .map(({ outbound }) => outbound.arrivalTime.slice(0, 10))
      .filter((day) => addDays(day, 1) <= latest);
    await Promise.all(
      [...new Set(arrivals)].slice(0, DAYS_TO_LOOK_CLOSER - count).map((day) => {
        const last = addDays(day, maxStopDays);
        return collect(onward, [stop], {
          from: stop.iata,
          to: destination.iata,
          departure: addDays(day, 1),
          latestDeparture: last < latest ? last : latest,
        });
      })
    );
  };

  const lookAt = async (places: Place[]) => {
    const isNew = ({ iata }: Place) => iata !== origin.iata && iata !== destination.iata && !cities.has(iata);
    const added = places.filter(isNew);
    if (added.length === 0) return;
    for (const place of added) cities.set(place.iata, place);
    const groups = Array.from(
      { length: Math.ceil(added.length / CITIES_PER_ONWARD_SEARCH) },
      (_, index) =>
        added.slice(index * CITIES_PER_ONWARD_SEARCH, (index + 1) * CITIES_PER_ONWARD_SEARCH)
    );
    const periods = periodsOf(earliest, addDays(latest, -1));
    // Searches wait in line, so there and onward take turns: a city needs one of each.
    const outbound: Promise<void>[] = [];
    const next: Promise<void>[] = [];
    for (let turn = 0; turn < Math.max(periods.length, groups.length); turn += 1) {
      if (periods[turn]) {
        const [departure, latestDeparture] = periods[turn];
        outbound.push(
          collect(there, added, {
            from: origin.iata,
            to: listOf(added),
            departure,
            latestDeparture,
            onePerCity: true,
          })
        );
      }
      if (groups[turn]) {
        next.push(
          collect(onward, groups[turn], {
            from: listOf(groups[turn]),
            to: destination.iata,
            departure: addDays(earliest, 1),
            latestDeparture: latest,
          })
        );
      }
    }
    await Promise.all(
      groups.map(async (group, index) => {
        await Promise.all([...outbound, next[index]]);
        await Promise.all(group.map(lookCloser));
      })
    );
  };

  const waitForThrough = search({
    ...party,
    // Every stop is compared with this price, so it gets all the time there is.
    patienceMs: DEADLINE_MS,
    from: origin.iata,
    to: destination.iata,
    departure: earliest,
    latestDeparture: latest,
  });
  const wished = request.wishedStop ? [request.wishedStop] : [];
  const onTheWay = shortlistStopovers(origin.iata, destination.iata, CITIES_ON_THE_WAY).map(
    ({ place }) => place
  );
  const isWished = ({ iata }: Place) => wished.some((place) => place.iata === iata);
  const first = lookAt(
    [...wished, ...onTheWay.filter((place) => !isWished(place))].slice(0, CITIES_ON_THE_WAY)
  );

  const usable = (await waitForThrough).filter(arrivesInTime);
  const baseline = usable.find((flight) => !splitLongStop(flight, Infinity));
  if (!baseline) return null;
  known.baseline = baseline;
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
  const more = [...changes.values()].slice(0, CITIES_FROM_FLIGHTS).map(({ place }) => place);
  for (const flight of usable) {
    const long = splitLongStop(flight, maxHours);
    if (!long) continue;
    const stop = findPlace(long.iata, long.city, long.country);
    if (!cities.has(stop.iata)) more.push(stop);
    single.push({
      stop,
      choice: { hours: long.hours, tickets: [toTicket(flight)], price: Math.round(flight.price) },
    });
  }
  report();
  // Another airport of a city that is already looked at would only cost another search.
  const hasCity = ({ city }: Place) => [...cities.values()].some((place) => place.city === city);
  const extra = more.filter((place, index) =>
    single.some(({ stop }) => stop.iata === place.iata) ||
    (!hasCity(place) && more.findIndex(({ city }) => city === place.city) === index)
  );
  await Promise.all([first, lookAt(extra)]);
  return summarize(baseline);
}

import {
  airlinesOf,
  layoversOf,
  type KiwiFlight,
  type KiwiSearch,
} from "@/lib/search/open/kiwi";
import { startRunningClock } from "@/lib/search/open/clock";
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
import { CURRENCY_RATES_FROM_EUR, type Place } from "@/types/travel";

/** Shorter than this is a connection, not a visit. */
const MIN_STOP_HOURS = 18;
const CITIES_ON_THE_WAY = 8;
/** Further cities, where the cheapest flights change planes. */
const CITIES_FROM_FLIGHTS = 4;
/** With time left, each of these parts of the window is asked for first flights on its own. */
const PERIODS = 3;
/** After this no further days are looked up, so that the search comes to an end. */
const MORE_DAYS_UNTIL_MS = 60_000;
/** Rough price of a flight per kilometre. It only decides which city is looked up first. */
const EUR_PER_KM = 0.04;
/** Onward flights on other days may cost this much less than the cheapest one known. */
const CHEAPER_ON_OTHER_DAYS = 0.8;
/** Airports closer together than this serve the same city. */
const SAME_CITY_KM = 90;
const HOURS_PER_DAY = 24;
/** Cities without an answer by then are listed as not priced. */
const DEADLINE_MS = 90_000;
/** Results appear one by one, so a stubborn search may take longer here than elsewhere. */
const PATIENCE_MS = 78_000;

type Search = (search: KiwiSearch) => Promise<KiwiFlight[]>;

const daysBetween = (first: string, last: string) =>
  Math.round((Date.parse(last) - Date.parse(first)) / (HOURS_PER_DAY * 3_600_000));

/** The local day some hours after a local time. */
const dayAfter = (local: string, hours: number) =>
  new Date(Date.parse(`${local}Z`) + hours * 3_600_000).toISOString().slice(0, 10);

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
 * Kiwi.com gives out few answers, so each one has to count:
 * 1. One answer has the cheapest first flight to every city.
 * 2. One answer per city has the onward flights for the days after that first flight. So
 *    every answer makes a stop that works, the most promising city first.
 * 3. One answer has single tickets that wait long enough on the way.
 * 4. With time left, first flights on other days make stops cheaper or longer.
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
  const clock = startRunningClock();
  const tooLate = clock.reaches(DEADLINE_MS);
  /** Nothing, if there is no answer or if it comes too late. */
  const ask = (route: Partial<KiwiSearch> & Pick<KiwiSearch, "from" | "to" | "departure">) =>
    Promise.race([
      search({ ...party, ...route }).catch((): KiwiFlight[] => []),
      tooLate.then((): KiwiFlight[] => []),
    ]);
  // After the cheapest first flight there should be days left for the stop, so that flight
  // is looked for in the earlier part of the window, but in at least half of it.
  const windowDays = daysBetween(earliest, latest);
  const lastStart = addDays(
    earliest,
    Math.max(0, Math.floor(windowDays / 2), windowDays - maxStopDays - 1)
  );

  const cities = new Map<string, Place>();
  /** Flights per city, to it and on from it. */
  const there = new Map<string, KiwiFlight[]>();
  const onward = new Map<string, KiwiFlight[]>();
  /** Where the cheapest flights change planes, in order of price. */
  const changes = new Map<string, { place: Place; waitHours: number }>();
  /** Arrival days per city for which onward flights were asked. */
  const askedDays = new Map<string, Set<string>>();
  const lookedAt = new Set<string>();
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
    route: Pick<
      KiwiSearch,
      "from" | "to" | "departure" | "latestDeparture" | "onePerCity" | "isUrgent"
    >
  ) => {
    for (const flight of await ask(route)) {
      const { segments } = flight.outbound;
      const stop =
        flightsByCity === there
          ? cityOf(segments.at(-1)!.to, segments.at(-1)!.toCity, places)
          : cityOf(segments[0].from, segments[0].fromCity, places);
      if (stop) flightsByCity.set(stop.iata, [...(flightsByCity.get(stop.iata) ?? []), flight]);
    }
    report();
  };

  /** The cheapest flight to each city. One answer is enough for all of them. */
  const findFirstFlights = (places: Place[], departure: string, latestDeparture: string) =>
    collect(there, places, {
      from: origin.iata,
      to: listOf(places),
      departure,
      latestDeparture,
      onePerCity: true,
      isUrgent: true,
    });

  /** The cheapest first flight whose days in the city were not asked for yet. */
  const nextFirstFlight = (stop: Place): KiwiFlight | undefined =>
    (there.get(stop.iata) ?? [])
      .filter(
        (flight) =>
          reasonable(flight, origin.iata, stop.iata) &&
          dayAfter(flight.outbound.arrivalTime, MIN_STOP_HOURS) <= latest &&
          !askedDays.get(stop.iata)?.has(flight.outbound.arrivalTime.slice(0, 10))
      )
      .sort((a, b) => a.price - b.price)[0];

  /**
   * Onward flights for the days after a first flight. Asked for the whole window, the
   * cheapest ones are often on days that do not go with any first flight.
   */
  const findOnwardFlights = async (stop: Place, { outbound: { arrivalTime } }: KiwiFlight) => {
    askedDays.set(
      stop.iata,
      new Set([...(askedDays.get(stop.iata) ?? []), arrivalTime.slice(0, 10)])
    );
    const longest = dayAfter(arrivalTime, maxHours);
    const last = longest < latest ? longest : latest;
    const soonest = new Date(Date.parse(`${arrivalTime}Z`) + MIN_STOP_HOURS * 3_600_000);
    const day = soonest.toISOString().slice(0, 10);
    // Late on its first day hardly a flight is left, and earlier ones would fill the answer.
    const isLate = soonest.getUTCHours() >= 12 && addDays(day, 1) <= last;
    await collect(onward, [stop], {
      from: stop.iata,
      to: destination.iata,
      departure: isLate ? addDays(day, 1) : day,
      latestDeparture: last,
    });
  };

  /** About what the whole way costs, to begin with the most promising city. */
  const guessPrice = (stop: Place, first: KiwiFlight) =>
    first.price +
    (airportDistanceKm(stop.iata, destination.iata) ?? 0) *
      EUR_PER_KM *
      CURRENCY_RATES_FROM_EUR[request.currency] *
      request.travelers;

  /** One more search per city, unless it can bring nothing new. */
  const continueFrom = (places: Place[]) =>
    Promise.all(
      places
        .flatMap((stop) => {
          const first = nextFirstFlight(stop);
          if (!first) return [];
          const choices = choicesFor(stop);
          const cheapestOnward = Math.min(...(onward.get(stop.iata) ?? []).map(({ price }) => price));
          const isUseful =
            choices.length < 2 ||
            first.price + cheapestOnward * CHEAPER_ON_OTHER_DAYS < choices[0].price;
          const rank =
            guessPrice(stop, first) *
            // The wish comes first, and a city without any price goes before a second one.
            (stop.iata === request.wishedStop?.iata ? 0 : choices.length === 0 ? 1 : 100);
          return isUseful ? [{ stop, first, rank }] : [];
        })
        .sort((a, b) => a.rank - b.rank)
        .map(({ stop, first }) => findOnwardFlights(stop, first))
    );

  const lookAt = async (places: Place[]) => {
    const added = places.filter(
      ({ iata }) => iata !== origin.iata && iata !== destination.iata && !lookedAt.has(iata)
    );
    if (added.length === 0) return;
    for (const place of added) {
      lookedAt.add(place.iata);
      cities.set(place.iata, place);
    }
    await findFirstFlights(added, earliest, lastStart);
    await continueFrom(added);
  };

  /** First flights in each part of the window, for other days than the cheapest one. */
  const lookAtMoreDays = async () => {
    const hasTime = () => clock.elapsedMs() < MORE_DAYS_UNTIL_MS;
    const places = [...cities.values()].filter(({ iata }) => lookedAt.has(iata));
    if (places.length === 0 || !hasTime()) return;
    await Promise.all(
      periodsOf(earliest, addDays(latest, -1)).map(([from, to]) => findFirstFlights(places, from, to))
    );
    if (hasTime()) await continueFrom(places);
  };

  /** Single tickets that wait long enough. Their city needs no further search. */
  const addLongStops = (flights: KiwiFlight[]) => {
    for (const flight of flights.filter(arrivesInTime)) {
      const long = splitLongStop(flight, maxHours);
      if (!long) continue;
      const stop = findPlace(long.iata, long.city, long.country);
      if (!cities.has(stop.iata)) cities.set(stop.iata, stop);
      single.push({
        stop,
        choice: { hours: long.hours, tickets: [toTicket(flight)], price: Math.round(flight.price) },
      });
    }
  };

  const wholeWay = {
    from: origin.iata,
    to: destination.iata,
    departure: earliest,
    latestDeparture: latest,
    isUrgent: true,
  };
  try {
    // Every stop is compared with this price, so it gets all the time there is.
    const waitForThrough = search({ ...party, ...wholeWay, patienceMs: DEADLINE_MS });
    const wished = request.wishedStop ? [request.wishedStop] : [];
    const onTheWay = shortlistStopovers(origin.iata, destination.iata, CITIES_ON_THE_WAY).map(
      ({ place }) => place
    );
    const isWished = ({ iata }: Place) => wished.some((place) => place.iata === iata);
    const first = lookAt(
      [...wished, ...onTheWay.filter((place) => !isWished(place))].slice(0, CITIES_ON_THE_WAY)
    );
    const through = await waitForThrough;
    const usable = through.filter(arrivesInTime);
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
    addLongStops(through);
    report();
    const longStops = ask({ ...wholeWay, waitHours: [MIN_STOP_HOURS, maxHours] }).then((flights) => {
      addLongStops(flights);
      report();
    });
    // Another airport of a city that is already looked at would only cost another search.
    const isLookedAt = ({ city }: Place) =>
      [...lookedAt].some((iata) => cities.get(iata)?.city === city);
    const extra = [...changes.values()]
      .map(({ place }) => place)
      .filter(
        (place, index, all) =>
          !isLookedAt(place) && all.findIndex(({ city }) => city === place.city) === index
      )
      .slice(0, CITIES_FROM_FLIGHTS);
    await Promise.all([first, longStops, lookAt(extra)]);
    await lookAtMoreDays();
    return summarize(baseline);
  } finally {
    clock.stop();
  }
}

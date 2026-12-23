import { buildGoogleFlightsTfsUrl } from "@/lib/booking/googleFlightsTfs";
import type { FlightOffer } from "@/lib/search/providers/googleFlights";
import type { StaySearch } from "@/lib/search/providers/stays";
import {
  addDays,
  compareCosts,
  planStopoverLegs,
  rankOptions,
  shortlistStopovers,
  splitNights,
  type StopoverCandidate,
  type StopoverDirection,
} from "@/lib/stopover/plan";
import type {
  FlightLegRequest,
  FlightSearchSpec,
  Place,
  StopoverOption,
  StopoverRequest,
  StopoverResponse,
  StopoverStay,
  StopoverTicket,
} from "@/types/travel";

export type PricedFlight = Pick<
  FlightOffer,
  "price" | "airline" | "durationText" | "bookingLookup"
> &
  // An estimate knows no specific flight and so no stops.
  Partial<Pick<FlightOffer, "stops">>;

/** Supplies prices. Null means "no price"; the reason is listed in `issues`. */
export interface StopoverPriceSource {
  kind: StopoverResponse["priceSource"];
  flight(search: FlightSearchSpec): Promise<PricedFlight | null>;
  /** One paid call per lookup. */
  stay(search: StaySearch): Promise<StopoverStay | null>;
  callsLeft(): number;
  callsUsed(): number;
  callLimit: number;
  issues(): string[];
}

/** Writes why a stop is worth it, keyed by airport code. Receives no prices and may not add any. */
export type DescribeStopovers = (
  places: Place[]
) => Promise<Record<string, string>>;

// Paid calls: 2 for the direct trip, 4 + 2 multi-city, 3 stays, 3 one-way = 14.
const CITIES_TO_PRICE = 4;
const CITIES_TO_TRY_ON_RETURN = 2;
const OPTIONS_TO_SHOW = 3;
const CALLS_FOR_SEPARATE_TICKETS = 3;

interface FlightPlan {
  candidate: StopoverCandidate;
  direction: StopoverDirection;
  legs: FlightLegRequest[];
  checkIn: string;
  checkOut: string;
  ticketType: StopoverOption["ticketType"];
  flights: PricedFlight[];
  flightPrice: number;
  alternativeFlightPrice?: number;
}

function searchUrl(search: FlightSearchSpec): string {
  return (
    buildGoogleFlightsTfsUrl(search) ?? "https://www.google.com/travel/flights"
  );
}

function toTicket(
  flight: PricedFlight,
  search: FlightSearchSpec,
  leg?: FlightLegRequest
): StopoverTicket {
  return {
    price: flight.price,
    searchUrl: searchUrl(search),
    ...(leg ? { leg } : {}),
    ...(flight.bookingLookup ? { bookingLookup: flight.bookingLookup } : {}),
  };
}

const byFlightPrice = (a: FlightPlan, b: FlightPlan) =>
  a.flightPrice - b.flightPrice;

/** Finds stopovers between A and B and compares each whole trip with the direct one. */
export async function optimizeStopover(
  request: StopoverRequest,
  source: StopoverPriceSource,
  describe: DescribeStopovers = async () => ({})
): Promise<StopoverResponse> {
  const { origin, destination, startDate, totalNights } = request;
  const endDate = addDays(startDate, totalNights);
  const { nightsAtStopover, nightsAtDestination } = splitNights(request);
  const passengers = {
    travelers: request.travelers,
    currency: request.currency,
  };
  const oneWay = (leg: FlightLegRequest): FlightSearchSpec => ({
    ...passengers,
    tripType: "one-way",
    legs: [leg],
  });
  const multiCity = (legs: FlightLegRequest[]): FlightSearchSpec => ({
    ...passengers,
    tripType: "multi-city",
    legs,
  });
  const findStay = (
    place: Place,
    checkIn: string,
    checkOut: string,
    nights: number
  ) =>
    source.stay({
      ...passengers,
      city: place.city,
      country: place.country,
      checkIn,
      checkOut,
      nights,
    });

  // 1. The direct trip: what everything is compared with.
  const directSearch: FlightSearchSpec = {
    ...passengers,
    tripType: "round-trip",
    legs: [
      {
        originIata: origin.iata,
        destinationIata: destination.iata,
        date: startDate,
      },
      {
        originIata: destination.iata,
        destinationIata: origin.iata,
        date: endDate,
      },
    ],
  };
  const [directFlight, destinationStay] = await Promise.all([
    source.flight(directSearch),
    findStay(destination, startDate, endDate, totalNights),
  ]);

  // 2. Multi-city tickets: every city on the way out, the cheapest also on the way back.
  const candidates = shortlistStopovers(
    origin.iata,
    destination.iata,
    CITIES_TO_PRICE
  );
  const priceMultiCity = async (
    candidate: StopoverCandidate,
    direction: StopoverDirection
  ): Promise<FlightPlan | null> => {
    const planned = planStopoverLegs(request, candidate.place.iata, direction);
    const flight = await source.flight(multiCity(planned.legs));
    return (
      flight && {
        candidate,
        direction,
        ...planned,
        ticketType: "multi-city",
        flights: [flight],
        flightPrice: flight.price,
      }
    );
  };
  const priceAll = async (
    cities: StopoverCandidate[],
    direction: StopoverDirection
  ) =>
    (
      await Promise.all(cities.map((city) => priceMultiCity(city, direction)))
    ).filter((plan): plan is FlightPlan => plan !== null);

  const outbound = (await priceAll(candidates, "outbound")).sort(byFlightPrice);
  const promising =
    outbound.length > 0 ? outbound.map((plan) => plan.candidate) : candidates;
  const inbound = await priceAll(
    promising.slice(0, CITIES_TO_TRY_ON_RETURN),
    "return"
  );

  const cheapestPerCity = new Map<string, FlightPlan>();
  for (const plan of [...outbound, ...inbound].sort(byFlightPrice)) {
    const city = plan.candidate.place.iata;
    if (!cheapestPerCity.has(city)) cheapestPerCity.set(city, plan);
  }
  let plans = Array.from(cheapestPerCity.values()).slice(0, OPTIONS_TO_SHOW);

  const priceSeparately = async (
    legs: FlightLegRequest[]
  ): Promise<PricedFlight[] | null> => {
    if (source.callsLeft() < CALLS_FOR_SEPARATE_TICKETS) return null;
    const flights = await Promise.all(
      legs.map((leg) => source.flight(oneWay(leg)))
    );
    const priced = flights.filter((f): f is PricedFlight => f !== null);
    return priced.length === legs.length ? priced : null;
  };
  const sum = (flights: PricedFlight[]) =>
    flights.reduce((total, flight) => total + flight.price, 0);

  // No multi-city fare anywhere: separate one-way tickets for the best-placed city.
  if (plans.length === 0 && candidates.length > 0) {
    const [candidate] = candidates;
    const planned = planStopoverLegs(request, candidate.place.iata, "outbound");
    const flights = await priceSeparately(planned.legs);
    if (flights) {
      plans = [
        {
          candidate,
          direction: "outbound",
          ...planned,
          ticketType: "separate",
          flights,
          flightPrice: sum(flights),
        },
      ];
    }
  }

  // 3. What the extra nights cost, and why each city is worth them.
  const [stays, reasons] = await Promise.all([
    Promise.all(
      plans.map((plan) =>
        findStay(
          plan.candidate.place,
          plan.checkIn,
          plan.checkOut,
          nightsAtStopover
        )
      )
    ),
    describe(plans.map((plan) => plan.candidate.place)).catch(
      (): Record<string, string> => ({})
    ),
  ]);

  const toOption = (
    plan: FlightPlan,
    stay: StopoverStay | null
  ): StopoverOption => {
    const { place, detourPercent } = plan.candidate;
    const reason = reasons[place.iata];
    const isMultiCity = plan.ticketType === "multi-city";
    return {
      id: `${place.iata}-${plan.direction}`,
      stopover: place,
      direction: plan.direction,
      legs: plan.legs,
      nightsAtStopover,
      nightsAtDestination,
      ticketType: plan.ticketType,
      tickets: isMultiCity
        ? [toTicket(plan.flights[0], multiCity(plan.legs))]
        : plan.flights.map((flight, index) =>
            toTicket(flight, oneWay(plan.legs[index]), plan.legs[index])
          ),
      flightPrice: plan.flightPrice,
      ...(plan.alternativeFlightPrice !== undefined
        ? { alternativeFlightPrice: plan.alternativeFlightPrice }
        : {}),
      firstFlight: {
        leg: plan.legs[0],
        airline: plan.flights[0].airline,
        stops: plan.flights[0].stops,
        durationText: plan.flights[0].durationText,
      },
      ...(stay ? { stopoverStay: stay } : {}),
      ...compareCosts({
        flightPrice: plan.flightPrice,
        baselineFlightPrice: directFlight?.price,
        stopoverStayPrice: stay?.totalPrice,
        baselineStayPrice: destinationStay?.totalPrice,
        totalNights,
        nightsAtStopover,
      }),
      detourPercent,
      reason:
        reason ??
        (detourPercent <= 5
          ? `${place.city} is almost exactly on the way.`
          : `${place.city} adds about ${detourPercent}% to the distance.`),
      reasonSource: reason ? "ai" : "route",
    };
  };

  let priced = plans.map((plan, index) => ({ plan, stay: stays[index] }));
  let options = rankOptions(
    priced.map(({ plan, stay }) => toOption(plan, stay))
  );

  // 4. Would separate tickets make the best option cheaper still?
  const best = options[0];
  if (best?.ticketType === "multi-city") {
    const flights = await priceSeparately(best.legs);
    if (flights) {
      const separatePrice = sum(flights);
      priced = priced.map(({ plan, stay }) => {
        if (plan.candidate.place.iata !== best.stopover.iata) {
          return { plan, stay };
        }
        return {
          stay,
          plan:
            separatePrice < plan.flightPrice
              ? {
                  ...plan,
                  ticketType: "separate" as const,
                  flights,
                  flightPrice: separatePrice,
                  alternativeFlightPrice: plan.flightPrice,
                }
              : { ...plan, alternativeFlightPrice: separatePrice },
        };
      });
      options = rankOptions(
        priced.map(({ plan, stay }) => toOption(plan, stay))
      );
    }
  }

  const comparable = options.filter((o) => o.netDifference !== undefined);
  return {
    request,
    baseline: directFlight
      ? {
          flightPrice: directFlight.price,
          airline: directFlight.airline,
          stops: directFlight.stops,
          durationText: directFlight.durationText,
          ticket: toTicket(directFlight, directSearch),
          ...(destinationStay ? { destinationStay } : {}),
          totalCost: directFlight.price + (destinationStay?.totalPrice ?? 0),
        }
      : null,
    options,
    beatsBaseline:
      comparable.length > 0
        ? comparable.some((o) => (o.netDifference ?? 0) < 0)
        : null,
    priceSource: source.kind,
    searchesUsed: source.callsUsed(),
    searchLimit: source.callLimit,
    ...(source.kind === "live" ? { checkedAt: new Date().toISOString() } : {}),
    issues: source.issues(),
  };
}

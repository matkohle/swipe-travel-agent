import { estimateFlight, estimateFlightTimeText } from "@/lib/pricing/flight";
import { estimateStay, roomsFor } from "@/lib/pricing/stay";
import {
  optimizeStopover,
  type StopoverPriceSource,
} from "@/lib/stopover/optimizer";
import type { StopoverRequest, StopoverResponse } from "@/types/travel";

/**
 * What one leg costs as a share of the round trip on the same route. Our own
 * rough assumption: single legs cost more than half of a round trip.
 */
const LEG_SHARE = { "one-way": 0.6, "multi-city": 0.55 };

/** The same estimates the offline trips use. Never mixed with live prices. */
export const demoPriceSource: StopoverPriceSource = {
  kind: "demo",
  callLimit: 0,
  callsLeft: () => Number.POSITIVE_INFINITY,
  callsUsed: () => 0,
  issues: () => [],
  async flight({ tripType, legs, travelers, currency }) {
    const roundTripOn = (leg: (typeof legs)[number]) =>
      estimateFlight({
        originIata: leg.originIata,
        destinationIata: leg.destinationIata,
        departureDate: leg.date,
        travelers,
        currency,
      }).amount;
    return {
      price:
        tripType === "round-trip"
          ? roundTripOn(legs[0])
          : Math.round(
              legs.reduce((total, leg) => total + roundTripOn(leg), 0) *
                LEG_SHARE[tripType]
            ),
      airline: "Airline open",
      durationText: estimateFlightTimeText(legs[0]),
    };
  },
  async stay({ city, country, nights, travelers, currency }) {
    const roomNight = estimateStay({
      city,
      country,
      comfortLevel: "comfortable",
      currency,
    });
    return {
      name: `Comfortable stay in ${city}`,
      totalPrice: roomNight.amount * roomsFor(travelers) * nights,
      nights,
    };
  },
};

export function generateDemoStopovers(
  request: StopoverRequest
): Promise<StopoverResponse> {
  return optimizeStopover(request, demoPriceSource);
}

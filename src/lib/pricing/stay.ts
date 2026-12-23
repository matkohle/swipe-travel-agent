import { destinationByName } from "@/data/destinations";
import { buildStayBookingLinks } from "@/lib/booking/links";
import { rangeForPlace, type CostLevel, type EurRange } from "@/lib/pricing/cityCosts";
import { aiPrice, estimateFromEur, multiplyPrice } from "@/lib/pricing/price";
import {
  COMFORT_LABELS,
  ComfortLevelSchema,
  type AccommodationType,
  type ComfortLevel,
  type Currency,
  type Price,
  type StaySummary,
} from "@/types/travel";

/*
 * How a stay is estimated
 *
 * The cost level of the city and the comfort level give a typical low and high
 * price in euros for one double room and one night. Places in our catalogue
 * move that range up or down by their own factor. Two travellers share a room.
 *
 * All figures are our own rough assumptions, not taken from any source, hotel
 * or search. They ignore season and events, which is one reason why the ranges
 * are wide. The traveller's budget is deliberately not an input.
 */
export const STAY_ESTIMATE_LABEL = "Estimate from city and comfort level";

const ROOM_NIGHT_EUR: Record<ComfortLevel, Record<CostLevel, EurRange>> = {
  simple: {
    low: { lowEur: 25, highEur: 60 },
    moderate: { lowEur: 40, highEur: 85 },
    high: { lowEur: 65, highEur: 130 },
    "very-high": { lowEur: 90, highEur: 180 },
  },
  comfortable: {
    low: { lowEur: 50, highEur: 110 },
    moderate: { lowEur: 80, highEur: 160 },
    high: { lowEur: 120, highEur: 230 },
    "very-high": { lowEur: 170, highEur: 330 },
  },
  special: {
    low: { lowEur: 110, highEur: 260 },
    moderate: { lowEur: 160, highEur: 350 },
    high: { lowEur: 230, highEur: 480 },
    "very-high": { lowEur: 320, highEur: 700 },
  },
};

const COMFORT_DESCRIPTIONS: Record<ComfortLevel, string> = {
  simple: "Guesthouse, basic hotel or small apartment",
  comfortable: "Good mid-range hotel or apartment",
  special: "Upscale or design hotel",
};

const TRAVELERS_PER_ROOM = 2;

export function roomsFor(travelers: number): number {
  return Math.max(1, Math.ceil(travelers / TRAVELERS_PER_ROOM));
}

/** Estimated price of one room for one night. */
export function estimateStay(params: {
  city: string;
  country: string;
  comfortLevel: ComfortLevel;
  currency: Currency;
}): Price {
  const { lowEur, highEur } = rangeForPlace(
    ROOM_NIGHT_EUR[params.comfortLevel],
    params.city,
    params.country
  );
  const factor = destinationByName(params.city)?.roomFactor ?? 1;
  return estimateFromEur({
    lowEur: lowEur * factor,
    highEur: highEur * factor,
    currency: params.currency,
    sourceLabel: STAY_ESTIMATE_LABEL,
  });
}

/**
 * The three comfort levels in an area of the city, without naming a hotel.
 * `aiRoomNightRates` replaces our estimate where an AI model gave a figure.
 */
export function buildComfortStays(params: {
  city: string;
  country: string;
  neighborhood: string;
  type: AccommodationType;
  checkIn: string;
  checkOut: string;
  nights: number;
  travelers: number;
  currency: Currency;
  aiRoomNightRates?: Partial<Record<ComfortLevel, number>>;
}): StaySummary[] {
  const { city, country, neighborhood, type, checkIn, checkOut } = params;
  const { nights, travelers, currency } = params;
  const rooms = roomsFor(travelers);

  return ComfortLevelSchema.options.map((comfortLevel) => {
    const aiRate = params.aiRoomNightRates?.[comfortLevel];
    const roomNight = aiRate
      ? aiPrice(aiRate, currency)
      : estimateStay({ city, country, comfortLevel, currency });
    return {
      name: `${COMFORT_LABELS[comfortLevel]} stay in ${neighborhood}`,
      comfortLevel,
      type,
      neighborhood,
      nights,
      rooms,
      nightlyRate: roomNight.amount * rooms,
      checkIn,
      checkOut,
      highlights: [COMFORT_DESCRIPTIONS[comfortLevel]],
      isDirectListing: false,
      isLivePrice: false,
      price: multiplyPrice(roomNight, rooms * nights),
      bookingLinks: buildStayBookingLinks({
        city,
        country,
        checkIn,
        checkOut,
        travelers,
        currency,
        stayType: type,
        neighborhood,
      }),
    };
  });
}

/** The level a trip is priced with until the traveller picks another one. */
export function defaultStay(stays: StaySummary[]): StaySummary {
  return stays.find((stay) => stay.comfortLevel === "comfortable") ?? stays[0];
}

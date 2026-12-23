import { estimateActivity } from "@/lib/pricing/activity";
import { getTripCost } from "@/lib/pricing/budget";
import { estimateFlight, estimateFlightTimeText } from "@/lib/pricing/flight";
import { aiPrice, livePrice } from "@/lib/pricing/price";
import { buildComfortStays, defaultStay } from "@/lib/pricing/stay";
import {
  CurrencySchema,
  ItineraryCardSchema,
  type ItineraryCard,
  type Price,
  type StaySummary,
} from "@/types/travel";
import { z } from "zod";

/*
 * Trips saved before prices had a basis look like
 * { amount, currency, isEstimate, sourceLabel, checkedAt }. Three cases:
 *
 * - A provider returned the price: kept, now marked live.
 * - An AI model wrote it: kept, now marked as an unchecked AI estimate.
 * - The offline mode derived it from the budget: replaced by a real estimate.
 *
 * Hotels in the last two cases were generated or never checked, so they become
 * comfort levels with our own estimate.
 */
const LegacyPriceSchema = z.object({
  amount: z.number().nonnegative(),
  currency: CurrencySchema,
  isEstimate: z.boolean().default(true),
  sourceLabel: z.string(),
  checkedAt: z.string().optional(),
  sourceUrl: z.string().url().optional(),
});
type LegacyPrice = z.infer<typeof LegacyPriceSchema>;

const LIVE_LABEL = /SerpApi|SearchApi|Apify|^Google Flights · Live$/;

const LegacyCardSchema = ItineraryCardSchema.extend({
  flight: ItineraryCardSchema.shape.flight.extend({ price: LegacyPriceSchema }),
  stay: ItineraryCardSchema.shape.stay.extend({ price: LegacyPriceSchema }),
  stayOptions: z
    .array(ItineraryCardSchema.shape.stay.extend({ price: LegacyPriceSchema }))
    .optional(),
  activities: z
    .array(
      ItineraryCardSchema.shape.activities
        .unwrap()
        .element.extend({ price: LegacyPriceSchema })
    )
    .default([]),
});

function readLivePrice(price: LegacyPrice): Price | null {
  if (price.isEstimate || !price.checkedAt || !LIVE_LABEL.test(price.sourceLabel)) {
    return null;
  }
  return livePrice({ ...price, checkedAt: price.checkedAt });
}

function migrateCard(card: z.infer<typeof LegacyCardSchema>): ItineraryCard {
  const { travelers, currency } = card;
  const isDemo = card.providerUsed === "demo";
  const place = { city: card.destinationCity, country: card.destinationCountry };

  const liveFlight = readLivePrice(card.flight.price);
  const route = {
    originIata: card.flight.originIata,
    destinationIata: card.flight.destinationIata,
    ...(card.region !== "anywhere" ? { destinationRegion: card.region } : {}),
  };
  const flight: ItineraryCard["flight"] = {
    ...card.flight,
    isLivePrice: liveFlight !== null,
    price:
      liveFlight ??
      (isDemo
        ? estimateFlight({
            ...route,
            departureDate: card.flight.departureDate,
            travelers,
            currency,
          })
        : aiPrice(card.flight.price.amount, currency)),
  };
  if (!liveFlight && isDemo) {
    // The offline mode also guessed the airline and the connection.
    flight.airline = "Airline open";
    flight.routeSummary = `${route.originIata} → ${route.destinationIata}`;
    flight.durationText = estimateFlightTimeText(route);
    delete flight.stops;
  }

  const asLiveStay = (
    stay: z.infer<typeof LegacyCardSchema>["stay"]
  ): StaySummary[] => {
    const price = readLivePrice(stay.price);
    return price ? [{ ...stay, isLivePrice: true, price }] : [];
  };
  const [liveStay] = asLiveStay(card.stay);
  const comfortStays = liveStay
    ? []
    : buildComfortStays({
        ...place,
        neighborhood: card.stay.neighborhood,
        type: card.stay.type,
        checkIn: card.stay.checkIn,
        checkOut: card.stay.checkOut,
        nights: card.stay.nights,
        travelers,
        currency,
      });

  const migrated: ItineraryCard = {
    ...card,
    flight,
    stay: liveStay ?? defaultStay(comfortStays),
    stayOptions: liveStay
      ? (card.stayOptions ?? [card.stay]).flatMap(asLiveStay)
      : comfortStays,
    activities: card.activities.map((activity) => ({
      ...activity,
      price: isDemo
        ? estimateActivity({ ...place, travelers, currency })
        : aiPrice(activity.price.amount, currency),
    })),
  };
  if (migrated.stayOptions?.length === 0) delete migrated.stayOptions;
  if (!liveFlight && !liveStay) delete migrated.checkedAt;

  const budget = card.estimatedTotal + card.budgetDelta;
  migrated.estimatedTotal = getTripCost(migrated).total;
  migrated.budgetDelta = Math.round(budget - migrated.estimatedTotal);
  if (isDemo) {
    // The old sentence quoted how far the invented total was under budget.
    migrated.whyThisFits = `A ${card.durationDays}-day trip from ${route.originIata} to ${card.destinationCity}.`;
  }
  return migrated;
}

/** Reads one saved trip in today's or the old shape. Null if it is neither. */
export function readSavedTrip(raw: unknown): ItineraryCard | null {
  const current = ItineraryCardSchema.safeParse(raw);
  if (current.success) return current.data;
  const legacy = LegacyCardSchema.safeParse(raw);
  if (!legacy.success) return null;
  const migrated = ItineraryCardSchema.safeParse(migrateCard(legacy.data));
  return migrated.success ? migrated.data : null;
}

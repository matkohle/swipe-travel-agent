import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/booking/links";
import { roomsFor } from "@/lib/pricing/stay";
import { locateCity } from "@/lib/search/cityLocation";
import { createQueue, createSharedCache } from "@/lib/search/open/cache";
import { callOpenTool, OpenServerError } from "@/lib/search/open/mcp";
import type { StayOffer, StaySearch } from "@/lib/search/providers/stays";

/** trivago's own public server for assistants: https://mcp.trivago.com/docs */
export const TRIVAGO_URL = "https://mcp.trivago.com/mcp";
const TIMEOUT_MS = 20_000;
const PARALLEL_SEARCHES = 3;
const MAX_ROOMS = 6;

const DealSchema = z.object({
  advertiser: z.string(),
  price_per_night: z.string(),
  price_per_stay: z.string(),
  currency: z.string(),
  deal_url: z.string(),
  price_attributes: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
});
const HotelSchema = z.object({
  accommodation_name: z.string().min(1),
  hotel_rating: z.number().nullish(),
  review_rating: z.string().nullish(),
  review_count: z.string().nullish(),
  top_amenities: z.string().nullish(),
  distance: z.string().nullish(),
  main_image: z.string().nullish(),
  deals: z.array(DealSchema).min(1),
});

/** "1.168€", "£1,168" or "803€". Cents only count when there are exactly two of them. */
export function readTrivagoPrice(text: string): number | undefined {
  const figure = text.replace(/[^\d.,]/g, "");
  if (!/\d/.test(figure)) return undefined;
  const [, whole, cents] = /^(.*?)(?:[.,](\d{2}))?$/.exec(figure) ?? [];
  const amount = Number(`${(whole ?? "").replace(/[.,]/g, "")}.${cents ?? "0"}`);
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

export function readTrivagoHotels(raw: unknown, search: StaySearch): StayOffer[] {
  const list = z.object({ accommodations: z.array(z.unknown()) }).safeParse(raw);
  if (!list.success) throw new OpenServerError("unreadable", "mcp.trivago.com");
  return list.data.accommodations.flatMap((item): StayOffer[] => {
    const hotel = HotelSchema.safeParse(item);
    if (!hotel.success) return [];
    const { data } = hotel;
    const [deal] = data.deals
      .filter((offer) => offer.currency === search.currency)
      .flatMap((offer) => {
        const total = readTrivagoPrice(offer.price_per_stay);
        const url = sanitizeExternalUrl(offer.deal_url);
        return total && url ? [{ ...offer, total, url }] : [];
      })
      .sort((a, b) => a.total - b.total);
    if (!deal) return [];
    const photo = sanitizeExternalUrl(data.main_image ?? undefined);
    const score = Number(data.review_rating);
    const reviews = Number(data.review_count?.replace(/\D/g, ""));
    const isFree = deal.price_attributes.some(({ id }) => id === "freeCancellation");
    const hasBreakfast = deal.price_attributes.some(({ id }) => id === "breakfastIncluded");
    return [
      {
        engine: "trivago",
        name: data.accommodation_name,
        type: "boutique-hotel",
        neighborhood: data.distance ?? search.city,
        totalPrice: Math.round(deal.total),
        nightlyRate: Math.round(deal.total / Math.max(1, search.nights)),
        ...(score > 0 && score <= 10 ? { rating: score, ratingOutOf: 10 as const } : {}),
        ...(reviews > 0 ? { reviewCount: reviews } : {}),
        badges: [
          ...(data.hotel_rating ? [`${data.hotel_rating} stars`] : []),
          ...(isFree ? ["Free cancellation"] : []),
          ...(hasBreakfast ? ["Breakfast included"] : []),
        ],
        ...(photo ? { photos: [photo] } : {}),
        directListingUrl: deal.url,
        isDirectListing: true,
        seller: deal.advertiser,
        highlights: (data.top_amenities ?? "")
          .split(",")
          .map((text) => text.trim())
          .filter(Boolean)
          .slice(0, 4),
      },
    ];
  });
}

const cache = createSharedCache<StayOffer[]>();
const queue = createQueue(PARALLEL_SEARCHES);
export const clearTrivagoCache = () => cache.clear();

export interface TrivagoFilters {
  /** Guest rating out of 10. */
  minRating?: number;
  maxNightlyPrice?: number;
  /** For everyone, all rooms together. */
  minNightlyPrice?: number;
}

/** Hotels around the middle of a city with their cheapest offer. Throws OpenServerError. */
export async function searchTrivago(
  search: StaySearch,
  filters: TrivagoFilters = {}
): Promise<StayOffer[]> {
  const place = await locateCity(
    search.city,
    search.country,
    search.iata,
    search.area
  );
  if (!place) return [];
  const args = {
    latitude: place.lat,
    longitude: place.lon,
    arrival: search.checkIn,
    departure: search.checkOut,
    adults: search.travelers,
    rooms: Math.min(MAX_ROOMS, roomsFor(search.travelers)),
    currency: search.currency,
    country: "GB",
    language: "EN_GB",
    // Only 25 hotels come back, so the limit has to be part of the question.
    ...(search.maxNightlyPrice || filters.minNightlyPrice
      ? {
          price_range: {
            budgetType: "PRICE_PER_NIGHT",
            ...(search.maxNightlyPrice
              ? { maxPrice: Math.round(search.maxNightlyPrice) }
              : {}),
            ...(filters.minNightlyPrice
              ? { minPrice: Math.round(filters.minNightlyPrice) }
              : {}),
          },
        }
      : {}),
  };
  const found = await cache.get(JSON.stringify(args), () =>
    queue(async () =>
      readTrivagoHotels(
        await callOpenTool(
          TRIVAGO_URL,
          "trivago-accommodation-radius-search",
          args,
          TIMEOUT_MS
        ),
        search
      )
    )
  );
  return found.filter(
    (hotel) =>
      (filters.minRating === undefined || (hotel.rating ?? 0) >= filters.minRating) &&
      hotel.nightlyRate <= (filters.maxNightlyPrice ?? Infinity) &&
      hotel.nightlyRate >= (filters.minNightlyPrice ?? 0)
  );
}

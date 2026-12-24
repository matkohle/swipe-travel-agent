import { formatAirbnbRoomUrl, sanitizeExternalUrl } from "@/lib/booking/links";
import { TravelProviderError } from "@/lib/search/providers/errors";
import {
  asArray,
  asNumber,
  asRecord,
  asString,
} from "@/lib/search/providers/json";
import {
  requestProvider,
  type SearchSession,
} from "@/lib/search/providers/session";
import type {
  AccommodationType,
  Currency,
  LiveTravelEngine,
} from "@/types/travel";

export interface StayOffer {
  engine: LiveTravelEngine;
  name: string;
  type: AccommodationType;
  neighborhood: string;
  nightlyRate: number;
  /** Price for the whole stay. */
  totalPrice: number;
  rating?: number;
  /** The scale of `rating`. Missing means 5. */
  ratingOutOf?: 10;
  /** Who sells it at this price. */
  seller?: string;
  reviewCount?: number;
  badges?: string[];
  photos?: string[];
  directListingUrl?: string;
  isDirectListing: boolean;
  highlights: string[];
}

export interface StaySearch {
  city: string;
  country: string;
  /** Helps to tell places with the same name apart. */
  iata?: string;
  /** The part of an island or region to stay in. */
  area?: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  travelers: number;
  currency: Currency;
  maxNightlyPrice?: number;
  preferAirbnb?: boolean;
}

const STAY_TIMEOUT_MS = 15_000;
const STAY_OPTIONS = 3;

function extractPhotosFromArray(rawImages: unknown): string[] {
  if (!Array.isArray(rawImages)) return [];
  const urls: string[] = [];

  for (const item of rawImages) {
    if (urls.length >= 5) break;
    let candidate: string | undefined;
    if (typeof item === "string") {
      candidate = item;
    } else {
      const rec = asRecord(item);
      candidate =
        asString(rec?.original_image) ??
        asString(rec?.original) ??
        asString(rec?.url) ??
        asString(rec?.picture) ??
        asString(rec?.thumbnail);
    }

    const clean = sanitizeExternalUrl(candidate);
    if (clean && !urls.includes(clean)) {
      urls.push(clean);
    }
  }

  return urls;
}

function extractBadges(rawBadges: unknown, item: Record<string, unknown>): string[] {
  const badges: string[] = [];
  if (Array.isArray(rawBadges)) {
    for (const b of rawBadges) {
      const str = asString(b);
      if (str && !badges.includes(str)) badges.push(str);
    }
  }
  if (item.superhost === true && !badges.includes("Superhost")) {
    badges.push("Superhost");
  }
  if (item.guest_favorite === true && !badges.includes("Guest favorite")) {
    badges.push("Guest favorite");
  }
  return badges.slice(0, 4);
}

function extractAirbnbUrl(
  item: Record<string, unknown>,
  checkIn: string,
  checkOut: string,
  travelers: number
): string | undefined {
  const rawLink = asString(item.link) ?? asString(item.url);
  if (rawLink) {
    const formatted = formatAirbnbRoomUrl(rawLink, checkIn, checkOut, travelers);
    if (formatted) return formatted;
  }

  const roomId = asString(item.id) ?? asString(item.room_id) ?? asNumber(item.id)?.toString();
  if (roomId && /^\d+$/.test(roomId)) {
    return formatAirbnbRoomUrl(
      `https://www.airbnb.com/rooms/${roomId}`,
      checkIn,
      checkOut,
      travelers
    );
  }

  return undefined;
}

/** Works out nightly and whole-stay prices from whichever of the two is known. */
function completePrices(
  nightly: number | undefined,
  total: number | undefined,
  nights: number
): { nightlyRate: number; totalPrice: number } | null {
  const totalPrice = Math.round(total || (nightly ?? 0) * nights);
  const nightlyRate = Math.round(nightly || totalPrice / Math.max(1, nights));
  return totalPrice > 0 && nightlyRate > 0 ? { nightlyRate, totalPrice } : null;
}

function readAirbnbPrices(
  item: Record<string, unknown>,
  nights: number
): { nightlyRate: number; totalPrice: number } | null {
  const price = asRecord(item.price) ?? asRecord(item.pricing);
  if (price) {
    // SearchApi (and similar): the whole-stay price is its own field.
    const totalPart = asRecord(price.total);
    const ratePart = asRecord(price.per_night) ?? asRecord(price.rate);
    return completePrices(
      asNumber(price.nightly) ??
        asNumber(ratePart?.extracted_price) ??
        asNumber(ratePart?.amount) ??
        asNumber(price.rate),
      asNumber(price.extracted_total_price) ??
        asNumber(price.total_price) ??
        asNumber(totalPart?.extracted_price) ??
        asNumber(totalPart?.amount) ??
        asNumber(price.total),
      nights
    );
  }

  // SerpApi: one price whose meaning depends on its label, e.g. "for 5 nights".
  const amount = asNumber(item.extracted_price) ?? asNumber(item.price);
  const coversStay = /\d+\s+nights?/i.test(asString(item.price_qualifier) ?? "");
  return coversStay
    ? completePrices(undefined, amount, nights)
    : completePrices(
        amount ?? asNumber(item.nightly_rate),
        asNumber(item.total_price),
        nights
      );
}

function readCommonDetails(item: Record<string, unknown>) {
  const rating = asNumber(item.overall_rating) ?? asNumber(item.rating);
  const reviews =
    asNumber(item.reviews) ??
    asNumber(item.reviews_count) ??
    asNumber(item.review_count);
  return {
    ...(rating !== undefined
      ? { rating: Math.min(5, Math.max(0, Number(rating.toFixed(2)))) }
      : {}),
    ...(reviews !== undefined ? { reviewCount: Math.round(reviews) } : {}),
  };
}

export function parseAirbnbStays(
  payload: unknown,
  engine: LiveTravelEngine,
  search: StaySearch
): StayOffer[] {
  const root = asRecord(payload);
  const items = Array.isArray(payload)
    ? payload // Apify returns a bare list
    : [
        root?.organic_results, // SerpApi
        root?.properties, // SearchApi
      ].flatMap(asArray);

  return items.flatMap((raw): StayOffer[] => {
    const item = asRecord(raw);
    if (!item) return [];
    // SerpApi's title is generic ("Home in Austin"); its name is the listing's own.
    const name = asString(item.name) ?? asString(item.title);
    const prices = readAirbnbPrices(item, search.nights);
    if (!name || !prices) return [];

    const directListingUrl = extractAirbnbUrl(
      item,
      search.checkIn,
      search.checkOut,
      search.travelers
    );
    const badges = extractBadges(item.badges, item);
    const photos = extractPhotosFromArray(
      item.images ?? item.photos ?? (item.thumbnail ? [item.thumbnail] : [])
    );
    const neighborhood =
      asString(item.neighborhood) ??
      asString(item.location) ??
      `${search.city} Center`;

    return [
      {
        engine,
        name,
        type: "airbnb-apartment",
        neighborhood,
        ...prices,
        ...readCommonDetails(item),
        ...(badges.length > 0 ? { badges } : {}),
        ...(photos.length > 0 ? { photos } : {}),
        ...(directListingUrl ? { directListingUrl } : {}),
        isDirectListing: Boolean(directListingUrl),
        highlights:
          badges.length > 0
            ? badges
            : [`Direct Airbnb stay in ${neighborhood}`],
      },
    ];
  });
}

export function parseHotelStays(
  payload: unknown,
  engine: LiveTravelEngine,
  search: StaySearch
): StayOffer[] {
  return asArray(asRecord(payload)?.properties).flatMap((raw): StayOffer[] => {
    const item = asRecord(raw);
    const name = asString(item?.name) ?? asString(item?.title);
    if (!item || !name) return [];

    // SerpApi: rate_per_night / total_rate. SearchApi: price_per_night / total_price.
    const nightly =
      asRecord(item.rate_per_night) ?? asRecord(item.price_per_night);
    const total = asRecord(item.total_rate) ?? asRecord(item.total_price);
    const readAmount = (part: Record<string, unknown> | null) =>
      asNumber(part?.extracted_lowest) ??
      asNumber(part?.extracted_price) ??
      asNumber(part?.lowest) ??
      asNumber(part?.price);
    const prices = completePrices(
      readAmount(nightly),
      readAmount(total),
      search.nights
    );
    if (!prices) return [];

    const directListingUrl = sanitizeExternalUrl(asString(item.link));
    const photos = extractPhotosFromArray(item.images);
    const amenities = asArray(item.amenities)
      .map(asString)
      .filter((amenity): amenity is string => Boolean(amenity))
      .slice(0, 3);
    const propertyType = asString(item.type)?.toLowerCase() ?? "";
    const hotelClass = asString(item.hotel_class);

    return [
      {
        engine,
        name,
        type: propertyType.includes("rental")
          ? "airbnb-apartment"
          : propertyType.includes("resort")
            ? "resort-villa"
            : "boutique-hotel",
        neighborhood: asString(item.neighborhood) ?? `${search.city} Center`,
        ...prices,
        ...readCommonDetails(item),
        ...(hotelClass ? { badges: [hotelClass] } : {}),
        ...(photos.length > 0 ? { photos } : {}),
        ...(directListingUrl ? { directListingUrl } : {}),
        isDirectListing: Boolean(directListingUrl),
        highlights:
          amenities.length > 0 ? amenities : [`Verified stay in ${search.city}`],
      },
    ];
  });
}

/** Unrated stays count as average. */
const ratingOutOf5 = ({ rating, ratingOutOf }: StayOffer): number =>
  rating === undefined ? 4.2 : ratingOutOf === 10 ? rating / 2 : rating;

function scoreStayCandidate(candidate: StayOffer): number {
  return (
    (candidate.isDirectListing ? 10 : 0) +
    ratingOutOf5(candidate) * 2 +
    (candidate.photos?.length ? 1 : 0)
  );
}

export function pickDiverseStayCandidates(
  candidates: StayOffer[],
  maxNightlyPrice: number,
  limit = 3
): StayOffer[] {
  if (candidates.length === 0) return [];

  const deduped: StayOffer[] = [];
  const seenNames = new Set<string>();
  for (const candidate of candidates) {
    const key = candidate.name.toLowerCase().trim();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    deduped.push(candidate);
  }

  const withinBudget = deduped.filter(
    (c) => c.nightlyRate <= maxNightlyPrice * 1.05
  );
  const budgetPool = withinBudget.length > 0 ? withinBudget : deduped;
  const wellRated = budgetPool.filter((c) => ratingOutOf5(c) >= 3.7);
  const pool = [...(wellRated.length > 0 ? wellRated : budgetPool)].sort(
    (a, b) => a.totalPrice - b.totalPrice
  );

  if (pool.length <= limit) return pool;

  const pickBestInSlice = (slice: StayOffer[]): StayOffer | undefined =>
    [...slice].sort((a, b) => {
      const scoreDiff = scoreStayCandidate(b) - scoreStayCandidate(a);
      if (scoreDiff !== 0) return scoreDiff;
      return a.totalPrice - b.totalPrice;
    })[0];

  const t1 = Math.max(1, Math.floor(pool.length / 3));
  const t2 = Math.max(t1 + 1, Math.floor((pool.length * 2) / 3));

  const picked: StayOffer[] = [];
  const used = new Set<string>();

  for (const slice of [
    pool.slice(0, t1),
    pool.slice(t1, t2),
    pool.slice(t2),
  ]) {
    const choice = pickBestInSlice(slice);
    if (choice) {
      const key = choice.name.toLowerCase().trim();
      if (!used.has(key)) {
        used.add(key);
        picked.push(choice);
      }
    }
  }

  for (const candidate of pool) {
    if (picked.length >= limit) break;
    const key = candidate.name.toLowerCase().trim();
    if (!used.has(key)) {
      used.add(key);
      picked.push(candidate);
    }
  }

  return picked.slice(0, limit).sort((a, b) => a.totalPrice - b.totalPrice);
}

type StaySource = "hotels" | "airbnb";

function buildStayUrl(
  engine: "serpapi" | "searchapi",
  source: StaySource,
  search: StaySearch
): string {
  const isSerp = engine === "serpapi";
  const sp = new URLSearchParams({
    engine: source === "hotels" ? "google_hotels" : "airbnb",
    q: `${search.city}, ${search.country}`,
    check_in_date: search.checkIn,
    check_out_date: search.checkOut,
    adults: String(search.travelers),
    currency: search.currency,
  });
  if (source === "hotels") sp.set("hl", "en");
  if (search.maxNightlyPrice) {
    // Google Hotels filters by night, Airbnb by whole stay.
    const cap =
      search.maxNightlyPrice * (source === "hotels" ? 1 : search.nights);
    sp.set(isSerp ? "max_price" : "price_max", String(Math.round(cap)));
  }
  const endpoint = isSerp
    ? "https://serpapi.com/search.json"
    : "https://www.searchapi.io/api/v1/search";
  return `${endpoint}?${sp.toString()}`;
}

/** One paid search. Returns every usable stay, unsorted. */
export async function searchStaySource(
  session: SearchSession,
  engine: "serpapi" | "searchapi",
  apiKey: string,
  source: StaySource,
  search: StaySearch
): Promise<StayOffer[]> {
  const payload = await requestProvider(session, {
    provider: engine,
    apiKey,
    url: buildStayUrl(engine, source, search),
    timeoutMs: STAY_TIMEOUT_MS,
  });
  return source === "hotels"
    ? parseHotelStays(payload, engine, search)
    : parseAirbnbStays(payload, engine, search);
}

async function searchApifyStays(
  session: SearchSession,
  apiKey: string,
  search: StaySearch
): Promise<StayOffer[]> {
  const payload = await requestProvider(session, {
    provider: "apify",
    apiKey,
    url: "https://api.apify.com/v2/acts/jupri~airbnb/run-sync-get-dataset-items?timeout=12&memory=512",
    timeoutMs: STAY_TIMEOUT_MS,
    method: "POST",
    body: {
      location: [`${search.city}, ${search.country}`],
      trip_length: "date",
      check_in: search.checkIn,
      check_out: search.checkOut,
      adults: search.travelers,
      currency: search.currency,
      limit: 8,
    },
  });
  return parseAirbnbStays(payload, "apify", search);
}

/**
 * Finds up to three stays across price levels, using a second source only when the first
 * has fewer than three. Throws TravelProviderError when nothing usable was found.
 */
export async function searchStays(
  session: SearchSession,
  engine: Exclude<LiveTravelEngine, "kiwi" | "trivago">,
  apiKey: string,
  search: StaySearch
): Promise<StayOffer[]> {
  const pick = (stays: StayOffer[]) =>
    pickDiverseStayCandidates(
      stays,
      search.maxNightlyPrice ?? Number.POSITIVE_INFINITY,
      STAY_OPTIONS
    );

  let found: StayOffer[] = [];
  if (engine === "apify") {
    found = await searchApifyStays(session, apiKey, search);
  } else {
    const order: StaySource[] = search.preferAirbnb
      ? ["airbnb", "hotels"]
      : ["hotels", "airbnb"];
    for (const source of order) {
      try {
        found.push(
          ...(await searchStaySource(session, engine, apiKey, source, search))
        );
      } catch (error) {
        // Keep what the first source found if only the second one fails.
        if (found.length === 0) throw error;
      }
      if (found.length >= STAY_OPTIONS) break;
    }
  }

  if (found.length === 0) {
    throw new TravelProviderError({ kind: "no-results", provider: engine });
  }
  return pick(found);
}

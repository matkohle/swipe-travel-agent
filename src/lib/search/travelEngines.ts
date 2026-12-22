import {
  attachVerifiedBookingLinks,
  formatAirbnbRoomUrl,
  resolveTripDates,
  sanitizeExternalUrl,
} from "@/lib/booking/links";
import {
  isVerifiedDestinationImageUrl,
  resolveDestinationHeroImage,
} from "@/lib/constants/images";
import { fetchVerifiedCityPhoto } from "@/lib/search/destinationMedia";
import { fetchDestinationWeatherHint } from "@/lib/search/openWeather";
import type {
  AccommodationType,
  Currency,
  FlightBookingRequest,
  ItineraryCard,
  LiveTravelEngine,
  StaySummary,
  TripBrief,
  UserApiKeys,
} from "@/types/travel";

const FLIGHT_SEARCH_TIMEOUT_MS = 9_000;
const BOOKING_TOKEN_TIMEOUT_MS = 7_000;
const STAY_SEARCH_TIMEOUT_MS = 9_000;
const APIFY_ACTOR_TIMEOUT_MS = 12_000;

export interface LiveFlightResult {
  engine: LiveTravelEngine;
  airline: string;
  routeSummary: string;
  stops: number;
  durationText: string;
  flightNumber?: string;
  departureTime?: string;
  arrivalTime?: string;
  airlineLogoUrl?: string;
  priceAmount: number;
  bookingRequest?: FlightBookingRequest;
  directUrl?: string;
  sourceUrl?: string;
}

export interface LiveStayResult {
  engine: LiveTravelEngine;
  name: string;
  type: AccommodationType;
  neighborhood: string;
  nightlyRate: number;
  totalPrice: number;
  rating?: number;
  reviewCount?: number;
  badges?: string[];
  photos?: string[];
  directListingUrl?: string;
  isDirectListing: boolean;
  highlights: string[];
}

export interface EnrichItineraryResult {
  card: ItineraryCard;
  engineUsed: LiveTravelEngine | "none";
  hasLiveFlight: boolean;
  hasLiveStay: boolean;
  hasDirectListing: boolean;
}

interface FlightFetchParams {
  apiKey: string;
  originIata: string;
  destinationIata: string;
  startDate: string;
  endDate: string;
  travelers: number;
  currency: Currency;
  maxPrice: number;
}

interface StayFetchParams {
  apiKey: string;
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  travelers: number;
  currency: Currency;
  maxNightlyPrice: number;
  preferAirbnb?: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replaceAll(/[^0-9.]/g, "");
    if (!cleaned) return undefined;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function formatDurationMinutes(minutes?: number): string | undefined {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) {
    return undefined;
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours <= 0) return `${mins}m`;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  init?: RequestInit
): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

/* ---------- Shared Flight Parsing (SerpApi & SearchApi Google Flights) ---------- */

interface ParsedFlightOption {
  price: number;
  airline: string;
  flightNumber?: string;
  departureTime?: string;
  arrivalTime?: string;
  durationText: string;
  totalMinutes?: number;
  maxLayoverMinutes?: number;
  stops: number;
  airlineLogoUrl?: string;
  bookingToken?: string;
}

const MAX_REASONABLE_FLIGHT_STOPS = 1;
const MAX_REASONABLE_LAYOVER_MINUTES = 240;
const MAX_REASONABLE_FLIGHT_MINUTES = 960;

/**
 * Parses duration strings like "2h 15m", "14h", or "55m" into total minutes.
 */
export function parseFlightDurationMinutes(durationText: string): number | undefined {
  const normalized = durationText.trim().toLowerCase();
  if (!normalized) return undefined;
  const hoursMatch = normalized.match(/(\d+)\s*h/);
  const minsMatch = normalized.match(/(\d+)\s*m/);
  if (!hoursMatch && !minsMatch) return undefined;
  const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
  const mins = minsMatch ? Number(minsMatch[1]) : 0;
  const total = hours * 60 + mins;
  return Number.isFinite(total) && total > 0 ? total : undefined;
}

/**
 * Rejects unreasonable multi-stop, extreme-layover, or marathon flights (e.g., 20h+ or 2+ stops).
 */
export function isReasonableFlight(params: {
  stops: number;
  totalMinutes?: number;
  maxLayoverMinutes?: number;
  durationText?: string;
}): boolean {
  if (params.stops > MAX_REASONABLE_FLIGHT_STOPS) return false;
  if (
    params.maxLayoverMinutes !== undefined &&
    params.maxLayoverMinutes > MAX_REASONABLE_LAYOVER_MINUTES
  ) {
    return false;
  }
  const resolvedMinutes =
    params.totalMinutes ??
    (params.durationText
      ? parseFlightDurationMinutes(params.durationText)
      : undefined);
  if (
    resolvedMinutes !== undefined &&
    resolvedMinutes > MAX_REASONABLE_FLIGHT_MINUTES
  ) {
    return false;
  }
  return true;
}

function parseGoogleFlightsOption(
  rawOption: unknown,
  fallbackDuration: string
): ParsedFlightOption | null {
  const opt = asRecord(rawOption);
  if (!opt) return null;

  const price = asNumber(opt.price);
  if (price === undefined || price <= 0) return null;

  const rawLegs = Array.isArray(opt.flights) ? opt.flights : [];
  if (rawLegs.length === 0) return null;

  const firstLeg = asRecord(rawLegs[0]);
  const lastLeg = asRecord(rawLegs[rawLegs.length - 1]);
  if (!firstLeg || !lastLeg) return null;

  const airline =
    asString(firstLeg.airline) ?? asString(opt.airline) ?? "Major Airline";
  const flightNumber = asString(firstLeg.flight_number);
  const depAirport = asRecord(firstLeg.departure_airport);
  const arrAirport = asRecord(lastLeg.arrival_airport);
  const departureTime = asString(depAirport?.time);
  const arrivalTime = asString(arrAirport?.time);
  const totalMinutes = asNumber(opt.total_duration);
  const rawLayovers = Array.isArray(opt.layovers) ? opt.layovers : [];
  let maxLayoverMinutes: number | undefined;
  for (const layover of rawLayovers) {
    const layoverRec = asRecord(layover);
    const layoverMins = asNumber(layoverRec?.duration);
    if (layoverMins !== undefined) {
      maxLayoverMinutes =
        maxLayoverMinutes === undefined
          ? layoverMins
          : Math.max(maxLayoverMinutes, layoverMins);
    }
  }
  const durationText =
    formatDurationMinutes(totalMinutes) ??
    asString(opt.duration) ??
    fallbackDuration;
  const stops = Math.min(3, Math.max(0, rawLegs.length - 1));
  const airlineLogoUrl = sanitizeExternalUrl(
    asString(opt.airline_logo) ?? asString(firstLeg.airline_logo)
  );
  const bookingToken = asString(opt.booking_token);

  return {
    price: Math.round(price),
    airline,
    ...(flightNumber ? { flightNumber } : {}),
    ...(departureTime ? { departureTime } : {}),
    ...(arrivalTime ? { arrivalTime } : {}),
    durationText,
    ...(totalMinutes !== undefined ? { totalMinutes } : {}),
    ...(maxLayoverMinutes !== undefined ? { maxLayoverMinutes } : {}),
    stops,
    ...(airlineLogoUrl ? { airlineLogoUrl } : {}),
    ...(bookingToken ? { bookingToken } : {}),
  };
}

function scoreFlightOption(option: ParsedFlightOption): number {
  const durationPenalty = Math.round((option.totalMinutes ?? 240) * 0.15);
  return option.price + option.stops * 45 + durationPenalty;
}

function pickCheapestFlightOption(
  payload: unknown
): { cheapest: ParsedFlightOption; sourceUrl?: string } | null {
  const root = asRecord(payload);
  if (!root || root.error) return null;

  const bestFlights = Array.isArray(root.best_flights) ? root.best_flights : [];
  const otherFlights = Array.isArray(root.other_flights)
    ? root.other_flights
    : [];
  const allRaw = [...bestFlights, ...otherFlights];

  const reasonableOptions = allRaw
    .map((item) => parseGoogleFlightsOption(item, "Varies"))
    .filter((item): item is ParsedFlightOption => item !== null)
    .filter((item) =>
      isReasonableFlight({
        stops: item.stops,
        totalMinutes: item.totalMinutes,
        maxLayoverMinutes: item.maxLayoverMinutes,
        durationText: item.durationText,
      })
    )
    .sort((a, b) => scoreFlightOption(a) - scoreFlightOption(b));

  if (reasonableOptions.length === 0) return null;

  const searchMeta = asRecord(root.search_metadata);
  const sourceUrl = sanitizeExternalUrl(
    asString(searchMeta?.google_flights_url)
  );

  return {
    cheapest: reasonableOptions[0],
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

function extractFlightBookingRequest(
  payload: unknown,
  fallbackBookWith: string
): FlightBookingRequest | undefined {
  const root = asRecord(payload);
  if (!root || root.error) return undefined;

  const bookingOptions = Array.isArray(root.booking_options)
    ? root.booking_options
    : [];

  for (const option of bookingOptions) {
    const optRec = asRecord(option);
    if (!optRec) continue;

    const together = asRecord(optRec.together) ?? optRec;
    const req = asRecord(together.booking_request);
    const bookingUrl = sanitizeExternalUrl(
      asString(req?.url) ?? asString(together.link)
    );
    if (!bookingUrl) continue;

    const postData = asString(req?.post_data);
    const bookWith =
      asString(together.book_with) ??
      (typeof together.airline === "string"
        ? asString(together.airline)
        : undefined) ??
      fallbackBookWith;
    const price = asNumber(together.price);
    const isAirlineDirect =
      typeof together.airline === "boolean"
        ? together.airline
        : typeof together.is_airline === "boolean"
          ? together.is_airline
          : undefined;

    return {
      url: bookingUrl,
      ...(postData ? { postData } : {}),
      bookWith,
      ...(price !== undefined && price > 0 ? { price: Math.round(price) } : {}),
      ...(isAirlineDirect !== undefined ? { isAirlineDirect } : {}),
    };
  }

  return undefined;
}

async function executeGoogleFlightsSearch(params: {
  endpoint: string;
  engine: LiveTravelEngine;
  flightParams: FlightFetchParams;
  maxPriceParamName: "max_price" | "price_max";
}): Promise<LiveFlightResult | null> {
  const { endpoint, engine, flightParams, maxPriceParamName } = params;

  const buildParams = (includeMaxPrice: boolean): URLSearchParams => {
    const sp = new URLSearchParams({
      engine: "google_flights",
      departure_id: flightParams.originIata,
      arrival_id: flightParams.destinationIata,
      outbound_date: flightParams.startDate,
      return_date: flightParams.endDate,
      adults: String(Math.max(1, Math.round(flightParams.travelers))),
      currency: flightParams.currency,
      stops: "2",
      hl: "en",
      api_key: flightParams.apiKey,
    });
    if (includeMaxPrice && flightParams.maxPrice > 0) {
      sp.set(maxPriceParamName, String(Math.round(flightParams.maxPrice)));
    }
    return sp;
  };

  let payload = await fetchJsonWithTimeout(
    `${endpoint}?${buildParams(true).toString()}`,
    FLIGHT_SEARCH_TIMEOUT_MS
  );
  let picked = pickCheapestFlightOption(payload);

  // If maxPrice filtered everything out, inspect cheapest live fare once without cap (never invent fares)
  if (!picked && flightParams.maxPrice > 0) {
    payload = await fetchJsonWithTimeout(
      `${endpoint}?${buildParams(false).toString()}`,
      FLIGHT_SEARCH_TIMEOUT_MS
    );
    picked = pickCheapestFlightOption(payload);
  }

  if (!picked) return null;

  const { cheapest, sourceUrl } = picked;
  let bookingRequest: FlightBookingRequest | undefined;

  if (cheapest.bookingToken) {
    const tokenParams = new URLSearchParams({
      engine: "google_flights",
      booking_token: cheapest.bookingToken,
      departure_id: flightParams.originIata,
      arrival_id: flightParams.destinationIata,
      outbound_date: flightParams.startDate,
      return_date: flightParams.endDate,
      adults: String(Math.max(1, Math.round(flightParams.travelers))),
      currency: flightParams.currency,
      hl: "en",
      api_key: flightParams.apiKey,
    });
    const bookingPayload = await fetchJsonWithTimeout(
      `${endpoint}?${tokenParams.toString()}`,
      BOOKING_TOKEN_TIMEOUT_MS
    );
    bookingRequest = extractFlightBookingRequest(
      bookingPayload,
      cheapest.airline
    );
  }

  const finalPrice =
    bookingRequest?.price && bookingRequest.price > 0
      ? bookingRequest.price
      : cheapest.price;
  const stopsLabel =
    cheapest.stops === 0
      ? "Nonstop"
      : `${cheapest.stops} stop${cheapest.stops > 1 ? "s" : ""}`;

  return {
    engine,
    airline: cheapest.airline,
    routeSummary: `${flightParams.originIata} → ${flightParams.destinationIata} · ${stopsLabel}`,
    stops: cheapest.stops,
    durationText: cheapest.durationText,
    ...(cheapest.flightNumber ? { flightNumber: cheapest.flightNumber } : {}),
    ...(cheapest.departureTime ? { departureTime: cheapest.departureTime } : {}),
    ...(cheapest.arrivalTime ? { arrivalTime: cheapest.arrivalTime } : {}),
    ...(cheapest.airlineLogoUrl
      ? { airlineLogoUrl: cheapest.airlineLogoUrl }
      : {}),
    priceAmount: Math.round(finalPrice),
    ...(bookingRequest ? { bookingRequest } : {}),
    ...(bookingRequest?.url ? { directUrl: bookingRequest.url } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

/**
 * Fetches live Google Flights round-trip pricing and booking request via SerpApi.
 */
export async function fetchSerpApiFlight(
  params: FlightFetchParams
): Promise<LiveFlightResult | null> {
  return executeGoogleFlightsSearch({
    endpoint: "https://serpapi.com/search.json",
    engine: "serpapi",
    flightParams: params,
    maxPriceParamName: "max_price",
  });
}

/**
 * Fetches live Google Flights round-trip pricing and booking request via SearchApi.
 */
export async function fetchSearchApiFlight(
  params: FlightFetchParams
): Promise<LiveFlightResult | null> {
  return executeGoogleFlightsSearch({
    endpoint: "https://www.searchapi.io/api/v1/search",
    engine: "searchapi",
    flightParams: params,
    maxPriceParamName: "price_max",
  });
}

/* ---------- Shared Stay Parsing (Airbnb & Google Hotels) ---------- */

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

function extractAirbnbPrices(
  item: Record<string, unknown>,
  nights: number
): { totalPrice: number; nightlyRate: number } | null {
  const priceObj = asRecord(item.price) ?? asRecord(item.pricing);
  let totalPrice: number | undefined;
  let nightlyRate: number | undefined;

  if (priceObj) {
    const totalSub = asRecord(priceObj.total);
    const rateSub = asRecord(priceObj.per_night) ?? asRecord(priceObj.rate);
    totalPrice =
      asNumber(priceObj.extracted_total_price) ??
      asNumber(priceObj.total_price) ??
      asNumber(totalSub?.extracted_price) ??
      asNumber(totalSub?.amount) ??
      asNumber(priceObj.total);

    nightlyRate =
      asNumber(priceObj.extracted_price) ??
      asNumber(priceObj.nightly) ??
      asNumber(rateSub?.extracted_price) ??
      asNumber(rateSub?.amount) ??
      asNumber(priceObj.rate) ??
      asNumber(priceObj.value);
  } else {
    nightlyRate = asNumber(item.price) ?? asNumber(item.nightly_rate);
    totalPrice = asNumber(item.total_price);
  }

  if (totalPrice === undefined && nightlyRate === undefined) {
    return null;
  }

  const resolvedTotal =
    totalPrice !== undefined && totalPrice > 0
      ? Math.round(totalPrice)
      : Math.round((nightlyRate ?? 0) * nights);
  const resolvedNightly =
    nightlyRate !== undefined && nightlyRate > 0
      ? Math.round(nightlyRate)
      : Math.round(resolvedTotal / Math.max(1, nights));

  if (resolvedTotal <= 0 || resolvedNightly <= 0) return null;
  return { totalPrice: resolvedTotal, nightlyRate: resolvedNightly };
}

function parseAirbnbCandidates(
  payload: unknown,
  params: {
    engine: LiveTravelEngine;
    city: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    travelers: number;
    maxNightlyPrice: number;
  }
): LiveStayResult[] {
  const root = asRecord(payload);
  if (!root || root.error) return [];

  const rawItems =
    (Array.isArray(root.properties) ? root.properties : null) ??
    (Array.isArray(root.results) ? root.results : null) ??
    (Array.isArray(root.listings) ? root.listings : null) ??
    [];

  const candidates: LiveStayResult[] = [];

  for (const raw of rawItems) {
    const item = asRecord(raw);
    if (!item) continue;

    const name = asString(item.title) ?? asString(item.name);
    if (!name) continue;

    const prices = extractAirbnbPrices(item, params.nights);
    if (!prices) continue;

    const directListingUrl = extractAirbnbUrl(
      item,
      params.checkIn,
      params.checkOut,
      params.travelers
    );

    const rawRating = asNumber(item.rating);
    const rating =
      rawRating !== undefined
        ? Math.min(5, Math.max(0, Number(rawRating.toFixed(2))))
        : undefined;

    const rawReviews =
      asNumber(item.reviews) ??
      asNumber(item.reviews_count) ??
      asNumber(item.review_count);
    const reviewCount =
      rawReviews !== undefined ? Math.max(0, Math.round(rawReviews)) : undefined;

    const badges = extractBadges(item.badges, item);
    const photos = extractPhotosFromArray(
      item.images ?? item.photos ?? (item.thumbnail ? [item.thumbnail] : [])
    );

    const neighborhood =
      asString(item.neighborhood) ??
      asString(item.location) ??
      `${params.city} Center`;

    candidates.push({
      engine: params.engine,
      name,
      type: "airbnb-apartment",
      neighborhood,
      nightlyRate: prices.nightlyRate,
      totalPrice: prices.totalPrice,
      ...(rating !== undefined ? { rating } : {}),
      ...(reviewCount !== undefined ? { reviewCount } : {}),
      ...(badges.length > 0 ? { badges } : {}),
      ...(photos.length > 0 ? { photos } : {}),
      ...(directListingUrl ? { directListingUrl } : {}),
      isDirectListing: Boolean(directListingUrl),
      highlights:
        badges.length > 0
          ? badges
          : [`Direct Airbnb stay in ${neighborhood}`],
    });
  }

  return pickDiverseStayCandidates(candidates, params.maxNightlyPrice, 3);
}

function parseGoogleHotelsCandidates(
  payload: unknown,
  params: {
    engine: LiveTravelEngine;
    city: string;
    nights: number;
    maxNightlyPrice: number;
  }
): LiveStayResult[] {
  const root = asRecord(payload);
  if (!root || root.error) return [];

  const rawProperties = Array.isArray(root.properties) ? root.properties : [];
  const candidates: LiveStayResult[] = [];

  for (const raw of rawProperties) {
    const prop = asRecord(raw);
    if (!prop) continue;

    const name = asString(prop.name) ?? asString(prop.title);
    if (!name) continue;

    const ratePerNightObj = asRecord(prop.rate_per_night);
    const totalRateObj = asRecord(prop.total_rate);

    const nightly =
      asNumber(ratePerNightObj?.extracted_lowest) ??
      asNumber(ratePerNightObj?.lowest) ??
      asNumber(prop.price_per_night);
    const total =
      asNumber(totalRateObj?.extracted_lowest) ??
      asNumber(totalRateObj?.lowest) ??
      asNumber(prop.total_price);

    if (nightly === undefined && total === undefined) continue;

    const totalPrice =
      total !== undefined && total > 0
        ? Math.round(total)
        : Math.round((nightly ?? 0) * params.nights);
    const nightlyRate =
      nightly !== undefined && nightly > 0
        ? Math.round(nightly)
        : Math.round(totalPrice / Math.max(1, params.nights));

    if (totalPrice <= 0 || nightlyRate <= 0) continue;

    const directListingUrl = sanitizeExternalUrl(asString(prop.link));
    const rawRating = asNumber(prop.overall_rating) ?? asNumber(prop.rating);
    const rating =
      rawRating !== undefined
        ? Math.min(5, Math.max(0, Number(rawRating.toFixed(2))))
        : undefined;
    const rawReviews = asNumber(prop.reviews);
    const reviewCount =
      rawReviews !== undefined ? Math.max(0, Math.round(rawReviews)) : undefined;

    const photos = extractPhotosFromArray(prop.images);
    const amenities = Array.isArray(prop.amenities)
      ? prop.amenities
          .map(asString)
          .filter((a): a is string => Boolean(a))
          .slice(0, 3)
      : [];
    const propType = asString(prop.type)?.toLowerCase() ?? "";
    const stayType: AccommodationType = propType.includes("rental")
      ? "airbnb-apartment"
      : propType.includes("resort")
        ? "resort-villa"
        : "boutique-hotel";

    const hotelClass = asString(prop.hotel_class);
    const badges = hotelClass ? [hotelClass] : [];

    candidates.push({
      engine: params.engine,
      name,
      type: stayType,
      neighborhood: asString(prop.neighborhood) ?? `${params.city} Center`,
      nightlyRate,
      totalPrice,
      ...(rating !== undefined ? { rating } : {}),
      ...(reviewCount !== undefined ? { reviewCount } : {}),
      ...(badges.length > 0 ? { badges } : {}),
      ...(photos.length > 0 ? { photos } : {}),
      ...(directListingUrl ? { directListingUrl } : {}),
      isDirectListing: Boolean(directListingUrl),
      highlights:
        amenities.length > 0
          ? amenities
          : [`Verified stay in ${params.city}`],
    });
  }

  return pickDiverseStayCandidates(candidates, params.maxNightlyPrice, 3);
}

function scoreStayCandidate(candidate: LiveStayResult): number {
  return (
    (candidate.isDirectListing ? 10 : 0) +
    (candidate.rating ?? 4.2) * 2 +
    (candidate.photos?.length ? 1 : 0)
  );
}

function pickDiverseStayCandidates(
  candidates: LiveStayResult[],
  maxNightlyPrice: number,
  limit = 3
): LiveStayResult[] {
  if (candidates.length === 0) return [];

  const deduped: LiveStayResult[] = [];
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
  const wellRated = budgetPool.filter((c) => (c.rating ?? 4.2) >= 3.7);
  const pool = [...(wellRated.length > 0 ? wellRated : budgetPool)].sort(
    (a, b) => a.totalPrice - b.totalPrice
  );

  if (pool.length <= limit) return pool;

  const pickBestInSlice = (slice: LiveStayResult[]): LiveStayResult | undefined =>
    [...slice].sort((a, b) => {
      const scoreDiff = scoreStayCandidate(b) - scoreStayCandidate(a);
      if (scoreDiff !== 0) return scoreDiff;
      return a.totalPrice - b.totalPrice;
    })[0];

  const t1 = Math.max(1, Math.floor(pool.length / 3));
  const t2 = Math.max(t1 + 1, Math.floor((pool.length * 2) / 3));

  const picked: LiveStayResult[] = [];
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

async function fetchStaysFromSerpApiAirbnb(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  const sp = new URLSearchParams({
    engine: "airbnb",
    q: `${params.city}, ${params.country}`,
    check_in_date: params.checkIn,
    check_out_date: params.checkOut,
    adults: String(Math.max(1, Math.round(params.travelers))),
    currency: params.currency,
    max_price: String(Math.max(25, Math.round(params.maxNightlyPrice))),
    api_key: params.apiKey,
  });

  const payload = await fetchJsonWithTimeout(
    `https://serpapi.com/search.json?${sp.toString()}`,
    STAY_SEARCH_TIMEOUT_MS
  );
  return parseAirbnbCandidates(payload, {
    engine: "serpapi",
    city: params.city,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    nights: params.nights,
    travelers: params.travelers,
    maxNightlyPrice: params.maxNightlyPrice,
  });
}

async function fetchStaysFromSerpApiHotels(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  const sp = new URLSearchParams({
    engine: "google_hotels",
    q: `${params.city}, ${params.country}`,
    check_in_date: params.checkIn,
    check_out_date: params.checkOut,
    adults: String(Math.max(1, Math.round(params.travelers))),
    currency: params.currency,
    max_price: String(Math.max(25, Math.round(params.maxNightlyPrice))),
    hl: "en",
    api_key: params.apiKey,
  });

  const payload = await fetchJsonWithTimeout(
    `https://serpapi.com/search.json?${sp.toString()}`,
    STAY_SEARCH_TIMEOUT_MS
  );
  return parseGoogleHotelsCandidates(payload, {
    engine: "serpapi",
    city: params.city,
    nights: params.nights,
    maxNightlyPrice: params.maxNightlyPrice,
  });
}

function mergeStayTiers(
  primary: LiveStayResult[],
  secondary: LiveStayResult[],
  maxNightlyPrice: number
): LiveStayResult[] {
  return pickDiverseStayCandidates(
    [...primary, ...secondary],
    maxNightlyPrice,
    3
  );
}

async function fetchSerpApiStays(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  if (params.preferAirbnb) {
    const airbnbs = await fetchStaysFromSerpApiAirbnb(params);
    if (airbnbs.length >= 3) return airbnbs.slice(0, 3);
    const hotels = await fetchStaysFromSerpApiHotels(params);
    return mergeStayTiers(airbnbs, hotels, params.maxNightlyPrice);
  }

  const hotels = await fetchStaysFromSerpApiHotels(params);
  if (hotels.length >= 3) return hotels.slice(0, 3);

  const airbnbs = await fetchStaysFromSerpApiAirbnb(params);
  return mergeStayTiers(hotels, airbnbs, params.maxNightlyPrice);
}

/**
 * Fetches a direct Airbnb or verified hotel listing from SerpApi.
 */
export async function fetchSerpApiStay(
  params: StayFetchParams
): Promise<LiveStayResult | null> {
  const stays = await fetchSerpApiStays(params);
  return stays[0] ?? null;
}

async function fetchSearchApiAirbnbs(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  const sp = new URLSearchParams({
    engine: "airbnb",
    q: `${params.city}, ${params.country}`,
    check_in_date: params.checkIn,
    check_out_date: params.checkOut,
    adults: String(Math.max(1, Math.round(params.travelers))),
    currency: params.currency,
    price_max: String(Math.max(25, Math.round(params.maxNightlyPrice))),
    api_key: params.apiKey,
  });

  const payload = await fetchJsonWithTimeout(
    `https://www.searchapi.io/api/v1/search?${sp.toString()}`,
    STAY_SEARCH_TIMEOUT_MS
  );
  return parseAirbnbCandidates(payload, {
    engine: "searchapi",
    city: params.city,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    nights: params.nights,
    travelers: params.travelers,
    maxNightlyPrice: params.maxNightlyPrice,
  });
}

/**
 * Fetches a direct Airbnb listing from SearchApi.
 */
export async function fetchSearchApiAirbnb(
  params: StayFetchParams
): Promise<LiveStayResult | null> {
  const stays = await fetchSearchApiAirbnbs(params);
  return stays[0] ?? null;
}

async function fetchSearchApiHotels(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  const sp = new URLSearchParams({
    engine: "google_hotels",
    q: `${params.city}, ${params.country}`,
    check_in_date: params.checkIn,
    check_out_date: params.checkOut,
    adults: String(Math.max(1, Math.round(params.travelers))),
    currency: params.currency,
    price_max: String(Math.max(25, Math.round(params.maxNightlyPrice))),
    api_key: params.apiKey,
  });

  const payload = await fetchJsonWithTimeout(
    `https://www.searchapi.io/api/v1/search?${sp.toString()}`,
    STAY_SEARCH_TIMEOUT_MS
  );
  return parseGoogleHotelsCandidates(payload, {
    engine: "searchapi",
    city: params.city,
    nights: params.nights,
    maxNightlyPrice: params.maxNightlyPrice,
  });
}

/**
 * Fetches a verified hotel listing from SearchApi Google Hotels.
 */
export async function fetchSearchApiHotel(
  params: StayFetchParams
): Promise<LiveStayResult | null> {
  const stays = await fetchSearchApiHotels(params);
  return stays[0] ?? null;
}

async function fetchSearchApiStays(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  if (params.preferAirbnb) {
    const airbnbs = await fetchSearchApiAirbnbs(params);
    if (airbnbs.length >= 3) return airbnbs.slice(0, 3);
    const hotels = await fetchSearchApiHotels(params);
    return mergeStayTiers(airbnbs, hotels, params.maxNightlyPrice);
  }

  const hotels = await fetchSearchApiHotels(params);
  if (hotels.length >= 3) return hotels.slice(0, 3);

  const airbnbs = await fetchSearchApiAirbnbs(params);
  return mergeStayTiers(hotels, airbnbs, params.maxNightlyPrice);
}

async function fetchApifyStays(
  params: StayFetchParams
): Promise<LiveStayResult[]> {
  const endpoint = `https://api.apify.com/v2/acts/jupri~airbnb/run-sync-get-dataset-items?token=${encodeURIComponent(
    params.apiKey
  )}&timeout=10&memory=512`;

  const payload = await fetchJsonWithTimeout(endpoint, APIFY_ACTOR_TIMEOUT_MS, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      location: [`${params.city}, ${params.country}`],
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      adults: Math.max(1, Math.round(params.travelers)),
      currency: params.currency,
      maxPrice: Math.max(25, Math.round(params.maxNightlyPrice)),
      limit: 8,
    }),
  });

  if (!Array.isArray(payload)) return [];

  return parseAirbnbCandidates(
    { properties: payload },
    {
      engine: "apify",
      city: params.city,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: params.nights,
      travelers: params.travelers,
      maxNightlyPrice: params.maxNightlyPrice,
    }
  );
}

/**
 * Optional live Airbnb actor probe via Apify REST API (used when Apify is the configured engine).
 */
export async function fetchApifyLiveSummary(
  params: StayFetchParams
): Promise<LiveStayResult | null> {
  const stays = await fetchApifyStays(params);
  return stays[0] ?? null;
}

/**
 * Resolves effective live travel engine keys from BYOK overrides and server environment.
 */
export function resolveEffectiveTravelKeys(keys?: UserApiKeys): {
  serpApiKey?: string;
  searchApiKey?: string;
  apifyApiToken?: string;
  configuredEngines: LiveTravelEngine[];
} {
  const serpApiKey =
    keys?.serpApiKey?.trim() || process.env.SERPAPI_API_KEY?.trim();
  const searchApiKey =
    keys?.searchApiKey?.trim() || process.env.SEARCHAPI_API_KEY?.trim();
  const apifyApiToken =
    keys?.apifyApiToken?.trim() || process.env.APIFY_API_TOKEN?.trim();

  const configuredEngines: LiveTravelEngine[] = [];
  if (serpApiKey) configuredEngines.push("serpapi");
  if (searchApiKey) configuredEngines.push("searchapi");
  if (apifyApiToken) configuredEngines.push("apify");

  return {
    ...(serpApiKey ? { serpApiKey } : {}),
    ...(searchApiKey ? { searchApiKey } : {}),
    ...(apifyApiToken ? { apifyApiToken } : {}),
    configuredEngines,
  };
}

async function fetchBestLiveFlight(
  brief: TripBrief,
  destinationIata: string,
  startDate: string,
  endDate: string,
  maxPrice: number,
  effectiveKeys: ReturnType<typeof resolveEffectiveTravelKeys>
): Promise<LiveFlightResult | null> {
  if (effectiveKeys.serpApiKey) {
    const serpFlight = await fetchSerpApiFlight({
      apiKey: effectiveKeys.serpApiKey,
      originIata: brief.originIata,
      destinationIata,
      startDate,
      endDate,
      travelers: brief.travelers,
      currency: brief.currency,
      maxPrice,
    });
    if (serpFlight) return serpFlight;
  }

  if (effectiveKeys.searchApiKey) {
    const searchApiFlight = await fetchSearchApiFlight({
      apiKey: effectiveKeys.searchApiKey,
      originIata: brief.originIata,
      destinationIata,
      startDate,
      endDate,
      travelers: brief.travelers,
      currency: brief.currency,
      maxPrice,
    });
    if (searchApiFlight) return searchApiFlight;
  }

  return null;
}

async function fetchBestLiveStays(
  card: ItineraryCard,
  brief: TripBrief,
  checkIn: string,
  checkOut: string,
  nights: number,
  maxNightlyPrice: number,
  effectiveKeys: ReturnType<typeof resolveEffectiveTravelKeys>
): Promise<LiveStayResult[]> {
  const preferAirbnb = card.stay.type === "airbnb-apartment";

  if (effectiveKeys.serpApiKey) {
    const serpStays = await fetchSerpApiStays({
      apiKey: effectiveKeys.serpApiKey,
      city: card.destinationCity,
      country: card.destinationCountry,
      checkIn,
      checkOut,
      nights,
      travelers: brief.travelers,
      currency: brief.currency,
      maxNightlyPrice,
      preferAirbnb,
    });
    if (serpStays.length > 0) return serpStays;
  }

  if (effectiveKeys.searchApiKey) {
    const searchApiStays = await fetchSearchApiStays({
      apiKey: effectiveKeys.searchApiKey,
      city: card.destinationCity,
      country: card.destinationCountry,
      checkIn,
      checkOut,
      nights,
      travelers: brief.travelers,
      currency: brief.currency,
      maxNightlyPrice,
      preferAirbnb,
    });
    if (searchApiStays.length > 0) return searchApiStays;
  }

  if (effectiveKeys.apifyApiToken) {
    const apifyStays = await fetchApifyStays({
      apiKey: effectiveKeys.apifyApiToken,
      city: card.destinationCity,
      country: card.destinationCountry,
      checkIn,
      checkOut,
      nights,
      travelers: brief.travelers,
      currency: brief.currency,
      maxNightlyPrice,
      preferAirbnb: true,
    });
    if (apifyStays.length > 0) return apifyStays;
  }

  return [];
}

function formatEngineSourceLabel(engine: LiveTravelEngine): string {
  switch (engine) {
    case "serpapi":
      return "Live · SerpApi";
    case "searchapi":
      return "Live · SearchApi";
    case "apify":
      return "Live · Apify";
  }
}

function formatFlightSourceLabel(engine: LiveTravelEngine): string {
  switch (engine) {
    case "serpapi":
      return "Google Flights · SerpApi";
    case "searchapi":
      return "Google Flights · SearchApi";
    case "apify":
      return "Google Flights · Live";
  }
}

function engineToGroundingMode(
  engine: LiveTravelEngine
): ItineraryCard["groundingMode"] {
  switch (engine) {
    case "serpapi":
      return "live-serpapi";
    case "searchapi":
      return "live-searchapi";
    case "apify":
      return "live-apify";
  }
}

function liveStayToSummary(
  liveStay: LiveStayResult,
  nights: number,
  checkIn: string,
  checkOut: string,
  currency: Currency,
  fallbackHighlights: string[],
  checkedAt: string
): StaySummary {
  return {
    name: liveStay.name,
    type: liveStay.type,
    neighborhood: liveStay.neighborhood,
    nights,
    nightlyRate: liveStay.nightlyRate,
    checkIn,
    checkOut,
    highlights:
      liveStay.highlights.length > 0 ? liveStay.highlights : fallbackHighlights,
    ...(liveStay.rating !== undefined ? { rating: liveStay.rating } : {}),
    ...(liveStay.reviewCount !== undefined
      ? { reviewCount: liveStay.reviewCount }
      : {}),
    ...(liveStay.badges?.length ? { badges: liveStay.badges } : {}),
    ...(liveStay.photos?.length ? { photos: liveStay.photos } : {}),
    ...(liveStay.directListingUrl
      ? { directListingUrl: liveStay.directListingUrl }
      : {}),
    isDirectListing: liveStay.isDirectListing,
    isLivePrice: true,
    price: {
      amount: liveStay.totalPrice,
      currency,
      isEstimate: false,
      sourceLabel: formatEngineSourceLabel(liveStay.engine),
      checkedAt,
      ...(liveStay.directListingUrl
        ? { sourceUrl: liveStay.directListingUrl }
        : {}),
    },
    bookingLinks: [],
  };
}

function mergeWeatherVibeTag(
  vibeTags: string[],
  weatherHint: string | null
): string[] {
  if (!weatherHint) return vibeTags;
  const alreadyHasWeather = vibeTags.some((tag) => /°C|°F/i.test(tag));
  if (alreadyHasWeather) return vibeTags;
  if (vibeTags.length < 5) {
    return [...vibeTags, weatherHint];
  }
  return [...vibeTags.slice(0, 4), weatherHint];
}

/**
 * Enriches a candidate itinerary in parallel with verified Wikipedia/Wikimedia city photography,
 * live Open-Meteo weather context, live Google Flights fares & booking requests, and up to 3 tiered Airbnb/hotel options.
 */
export async function enrichItineraryWithLiveTravelData(
  card: ItineraryCard,
  brief: TripBrief,
  keys: UserApiKeys
): Promise<EnrichItineraryResult> {
  const effectiveKeys = resolveEffectiveTravelKeys(keys);
  const resolvedDates = resolveTripDates(brief);
  const nights = Math.max(1, resolvedDates.durationDays);

  const flightCap = Math.max(50, Math.round(brief.totalBudget * 0.44));
  const stayCap = Math.max(50, Math.round(brief.totalBudget * 0.5));
  const maxNightly = Math.max(25, Math.round(stayCap / nights));

  const [cityPhotoUrl, weatherHint, liveFlight, liveStays] = await Promise.all([
    fetchVerifiedCityPhoto(card.destinationCity, card.destinationCountry),
    fetchDestinationWeatherHint(card.destinationCity, card.destinationCountry),
    fetchBestLiveFlight(
      brief,
      card.destinationIata,
      resolvedDates.startDate,
      resolvedDates.endDate,
      flightCap,
      effectiveKeys
    ),
    fetchBestLiveStays(
      card,
      brief,
      resolvedDates.startDate,
      resolvedDates.endDate,
      nights,
      maxNightly,
      effectiveKeys
    ),
  ]);

  const now = new Date().toISOString();
  let updatedCard: ItineraryCard = { ...card };

  if (liveFlight) {
    const flightSourceUrl = liveFlight.directUrl ?? liveFlight.sourceUrl;
    updatedCard = {
      ...updatedCard,
      flight: {
        airline: liveFlight.airline,
        routeSummary: liveFlight.routeSummary,
        stops: liveFlight.stops,
        durationText: liveFlight.durationText,
        originIata: brief.originIata,
        destinationIata: updatedCard.destinationIata,
        departureDate: resolvedDates.startDate,
        returnDate: resolvedDates.endDate,
        ...(liveFlight.flightNumber
          ? { flightNumber: liveFlight.flightNumber }
          : {}),
        ...(liveFlight.departureTime
          ? { departureTime: liveFlight.departureTime }
          : {}),
        ...(liveFlight.arrivalTime
          ? { arrivalTime: liveFlight.arrivalTime }
          : {}),
        ...(liveFlight.airlineLogoUrl
          ? { airlineLogoUrl: liveFlight.airlineLogoUrl }
          : {}),
        ...(liveFlight.bookingRequest
          ? { bookingRequest: liveFlight.bookingRequest }
          : {}),
        isLivePrice: true,
        price: {
          amount: liveFlight.priceAmount,
          currency: brief.currency,
          isEstimate: false,
          sourceLabel: formatFlightSourceLabel(liveFlight.engine),
          checkedAt: now,
          ...(flightSourceUrl ? { sourceUrl: flightSourceUrl } : {}),
        },
        bookingLinks: [],
      },
    };
  }

  const primaryLiveStay = liveStays.at(0);

  if (liveStays.length > 0) {
    const liveSummaries = liveStays.map((stayItem) =>
      liveStayToSummary(
        stayItem,
        nights,
        resolvedDates.startDate,
        resolvedDates.endDate,
        brief.currency,
        updatedCard.stay.highlights,
        now
      )
    );
    const affordableOptions = liveSummaries.filter(
      (opt) =>
        updatedCard.flight.price.amount + opt.price.amount <= brief.totalBudget
    );
    const finalStayOptions = (
      affordableOptions.length > 0
        ? affordableOptions
        : [liveSummaries[0]]
    ).slice(0, 3);

    const activitiesTotalPreview = updatedCard.activities.reduce(
      (sum, item) => sum + item.price.amount,
      0
    );
    const defaultStay =
      finalStayOptions.find(
        (_, index) =>
          index === 1 &&
          updatedCard.flight.price.amount +
            finalStayOptions[1].price.amount +
            activitiesTotalPreview <=
            brief.totalBudget
      ) ?? finalStayOptions[0];

    updatedCard = {
      ...updatedCard,
      stay: defaultStay,
      stayOptions: finalStayOptions,
    };
  }

  // Hero photo priority: Wikipedia verified city photo -> real stay photo -> existing verified -> curated/SVG
  const verifiedStayPhoto = primaryLiveStay?.photos?.find((photo) =>
    isVerifiedDestinationImageUrl(photo)
  );
  const existingVerifiedHero =
    !card.heroImageUrl.startsWith("data:") &&
    isVerifiedDestinationImageUrl(card.heroImageUrl)
      ? card.heroImageUrl
      : undefined;

  const preferredHeroInput =
    cityPhotoUrl ?? verifiedStayPhoto ?? existingVerifiedHero;
  const resolvedHero = resolveDestinationHeroImage(
    card.destinationCity,
    card.destinationCountry,
    card.destinationIata,
    card.region,
    preferredHeroInput
  );

  const activitiesTotal = updatedCard.activities.reduce(
    (sum, item) => sum + item.price.amount,
    0
  );
  const estimatedTotal = Math.round(
    updatedCard.flight.price.amount +
      updatedCard.stay.price.amount +
      activitiesTotal
  );
  const budgetDelta = Math.round(brief.totalBudget - estimatedTotal);

  const detectedEngine = liveFlight?.engine ?? primaryLiveStay?.engine;
  const engineUsed: LiveTravelEngine | "none" = detectedEngine ?? "none";

  updatedCard = attachVerifiedBookingLinks(
    {
      ...updatedCard,
      vibeTags: mergeWeatherVibeTag(updatedCard.vibeTags, weatherHint),
      heroImageUrl: resolvedHero.url,
      heroImageFallbackUrl: resolvedHero.fallbackUrl,
      heroAccentColor: resolvedHero.accentColor,
      estimatedTotal,
      budgetDelta,
      ...(detectedEngine
        ? {
            groundingMode: engineToGroundingMode(detectedEngine),
            checkedAt: now,
          }
        : {}),
    },
    brief
  );

  return {
    card: updatedCard,
    engineUsed,
    hasLiveFlight: Boolean(liveFlight),
    hasLiveStay: liveStays.length > 0,
    hasDirectListing: Boolean(updatedCard.stay.isDirectListing),
  };
}

import { buildGoogleFlightsTfsUrl } from "@/lib/booking/googleFlightsTfs";
import type {
  AccommodationType,
  ActivityItem,
  BookingLink,
  Currency,
  FlightSummary,
  ItineraryCard,
  StaySummary,
  TripBrief,
} from "@/types/travel";

const MS_PER_DAY = 86_400_000;
const MIN_FLEXIBLE_LEAD_DAYS = 14;
const DEFAULT_FLEXIBLE_LEAD_DAYS = 21;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_RE = /\b(20\d{2})\b/;

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

const BLOCKED_HOST_SUBSTRINGS = [
  "localhost",
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "placeholder",
  "yourdomain",
  "your-domain",
  "invalid",
  "fakeurl",
  "dummy",
];

function toUtcMidnight(date: Date = new Date()): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function parseIsoDateUtc(value?: string): Date | null {
  if (!value) return null;
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

function formatIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function isBlockedIpHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "::1" || lower === "[::1]" || lower === "0.0.0.0") {
    return true;
  }
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(lower);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }
  return false;
}

function extractMonthFromWindow(windowText: string): {
  monthIndex: number | null;
  explicitYear: number | null;
} {
  const lower = windowText.toLowerCase();
  const yearMatch = YEAR_RE.exec(lower);
  const explicitYear = yearMatch ? Number(yearMatch[1]) : null;

  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  for (const token of tokens) {
    if (token in MONTH_NAME_TO_INDEX) {
      return { monthIndex: MONTH_NAME_TO_INDEX[token], explicitYear };
    }
  }

  return { monthIndex: null, explicitYear };
}

/** The next Friday, so that a trip of up to three nights is a weekend. */
function nextFriday(date: Date): Date {
  return addDaysUtc(date, (5 - date.getUTCDay() + 7) % 7);
}

function alignToThuOrFriAroundTarget(target: Date, minStart: Date): Date {
  const day = target.getUTCDay(); // 0=Sun..6=Sat
  if (day === 4 || day === 5) return target;

  // Map day-of-week to closest Thursday/Friday while keeping lead >= minStart
  const offsets: Record<number, number> = {
    0: -2, // Sun -> Fri
    1: 3, // Mon -> Thu
    2: 2, // Tue -> Thu
    3: 1, // Wed -> Thu
    6: -1, // Sat -> Fri
  };

  const shifted = addDaysUtc(target, offsets[day] ?? 0);
  if (shifted >= minStart) {
    return shifted;
  }

  // Fallback forward to next Thursday
  const forwardDays = (4 - day + 7) % 7 || 7;
  const forwardThu = addDaysUtc(target, forwardDays);
  return forwardThu >= minStart ? forwardThu : minStart;
}

function findNextWeekendInMonth(
  year: number,
  monthIndex: number,
  minStart: Date
): Date | null {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0));
  if (lastDay < minStart) return null;

  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const cursorStart = minStart > firstOfMonth ? minStart : firstOfMonth;

  // Prefer the first upcoming Friday or Saturday in the target month
  for (
    let cursor = cursorStart;
    cursor <= lastDay;
    cursor = addDaysUtc(cursor, 1)
  ) {
    const dow = cursor.getUTCDay();
    if (dow === 5 || dow === 6) {
      return cursor;
    }
  }

  return cursorStart;
}

/**
 * Resolves exact or flexible brief dates into concrete YYYY-MM-DD dates and duration.
 */
export function resolveTripDates(brief: TripBrief): {
  startDate: string;
  endDate: string;
  durationDays: number;
} {
  if (brief.timeframeMode === "exact") {
    const exactStart = parseIsoDateUtc(brief.startDate);
    const exactEnd = parseIsoDateUtc(brief.endDate);
    if (exactStart && exactEnd && exactEnd > exactStart) {
      const durationDays = Math.max(
        1,
        Math.round((exactEnd.getTime() - exactStart.getTime()) / MS_PER_DAY)
      );
      return {
        startDate: formatIsoDateUtc(exactStart),
        endDate: formatIsoDateUtc(exactEnd),
        durationDays,
      };
    }
  }

  const durationDays = Math.min(
    21,
    Math.max(2, Math.round(brief.flexibleDays || 5))
  );
  const today = toUtcMidnight();
  const minStart = addDaysUtc(today, MIN_FLEXIBLE_LEAD_DAYS);

  const { monthIndex, explicitYear } = extractMonthFromWindow(
    brief.flexibleWindow || ""
  );

  let startDateObj: Date;

  if (monthIndex !== null) {
    let targetYear = explicitYear ?? today.getUTCFullYear();
    const lastDayOfTargetMonth = new Date(
      Date.UTC(targetYear, monthIndex + 1, 0)
    );

    if (explicitYear === null && lastDayOfTargetMonth < minStart) {
      targetYear += 1;
    }

    const midMonth = new Date(Date.UTC(targetYear, monthIndex, 15));
    if (midMonth >= minStart) {
      startDateObj = midMonth;
    } else {
      const nextWeekend = findNextWeekendInMonth(
        targetYear,
        monthIndex,
        minStart
      );
      if (nextWeekend) {
        startDateObj = nextWeekend;
      } else if (explicitYear === null) {
        startDateObj = new Date(Date.UTC(targetYear + 1, monthIndex, 15));
      } else {
        startDateObj = minStart;
      }
    }
  } else {
    const baseStart = addDaysUtc(today, DEFAULT_FLEXIBLE_LEAD_DAYS);
    startDateObj =
      durationDays <= 5
        ? alignToThuOrFriAroundTarget(baseStart, minStart)
        : baseStart;
  }

  if (durationDays <= 3) startDateObj = nextFriday(startDateObj);
  const endDateObj = addDaysUtc(startDateObj, durationDays);

  return {
    startDate: formatIsoDateUtc(startDateObj),
    endDate: formatIsoDateUtc(endDateObj),
    durationDays,
  };
}

/**
 * Validates and normalizes external HTTPS URLs while filtering localhost/placeholder domains.
 * Allows legitimate Google Search grounding redirect URLs.
 */
export function sanitizeExternalUrl(url?: string): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== "https:") return undefined;

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes(".")) return undefined;
  if (isBlockedIpHost(host)) return undefined;

  if (BLOCKED_HOST_SUBSTRINGS.some((token) => host.includes(token))) {
    return undefined;
  }

  const fullLower = parsed.toString().toLowerCase();
  if (fullLower.includes("placeholder")) {
    return undefined;
  }

  return parsed.toString();
}

export function formatAirbnbRoomUrl(
  rawUrl: string,
  checkIn: string,
  checkOut: string,
  travelers: number
): string | undefined {
  const sanitized = sanitizeExternalUrl(rawUrl);
  if (!sanitized) return undefined;

  try {
    const parsed = new URL(sanitized);
    if (
      parsed.hostname.toLowerCase().includes("airbnb.") &&
      /\/rooms\/\d+/.test(parsed.pathname)
    ) {
      parsed.searchParams.set("check_in", checkIn);
      parsed.searchParams.set("check_out", checkOut);
      parsed.searchParams.set(
        "adults",
        String(Math.max(1, Math.round(travelers)))
      );
      return parsed.toString();
    }
    return sanitized;
  } catch {
    return sanitized;
  }
}

/** The company behind a link, or what to call it if Drift does not know the site. */
function nameOfSeller(url: string, otherwise: string): string {
  const host = new URL(url).hostname.toLowerCase();
  if (host === "kiwi.com" || host.endsWith(".kiwi.com")) return "Kiwi.com";
  if (/(^|\.)trivago\./.test(host)) return "trivago";
  return otherwise;
}

/**
 * Searches on Booking.com and Airbnb with place, dates, guests and price limit
 * filled in. They open for the traveller; Drift does not read these sites.
 */
export function buildStaySearchLinks(params: {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  travelers: number;
  rooms: number;
  currency: Currency;
  maxNightlyPrice?: number;
}): BookingLink[] {
  const { city, country, checkIn, checkOut, travelers, rooms, currency } = params;
  const place = `${city}, ${country}`;
  const booking = new URL("https://www.booking.com/searchresults.html");
  booking.search = new URLSearchParams({
    ss: place,
    checkin: checkIn,
    checkout: checkOut,
    group_adults: String(travelers),
    no_rooms: String(rooms),
    group_children: "0",
    selected_currency: currency,
  }).toString();
  const airbnb = new URL(
    `https://www.airbnb.com/s/${encodeURIComponent(place.replaceAll(/[\s,/&]+/g, "-"))}/homes`
  );
  airbnb.search = new URLSearchParams({
    checkin: checkIn,
    checkout: checkOut,
    adults: String(travelers),
    currency,
    ...(params.maxNightlyPrice
      ? { price_max: String(Math.round(params.maxNightlyPrice)) }
      : {}),
  }).toString();
  return [
    {
      provider: "Booking.com",
      label: "Search Booking.com",
      url: booking.toString(),
      kind: "partner-search",
    },
    {
      provider: "Airbnb",
      label: "Search Airbnb",
      url: airbnb.toString(),
      kind: "partner-search",
    },
  ];
}

function isAirbnbRoomUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname.toLowerCase().includes("airbnb.") &&
      /\/rooms\/\d+/.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

/**
 * Builds exactly one verified flight booking link (direct live booking URL or pre-filled Google Flights tfs link).
 */
export function buildFlightBookingLinks(params: {
  originIata: string;
  destinationIata: string;
  startDate: string;
  endDate: string;
  travelers: number;
  currency: Currency;
  directUrl?: string;
}): BookingLink[] {
  const originIata = params.originIata.trim().toUpperCase();
  const destinationIata = params.destinationIata.trim().toUpperCase();
  const travelers = Math.max(1, Math.round(params.travelers));
  const { startDate, endDate, currency, directUrl } = params;

  const sanitizedDirect = sanitizeExternalUrl(directUrl);
  if (sanitizedDirect) {
    const isGoogleFlights = sanitizedDirect
      .toLowerCase()
      .includes("google.com/travel/flights");
    return [
      {
        provider: isGoogleFlights ? "Google Flights" : nameOfSeller(sanitizedDirect, "Airline"),
        label: isGoogleFlights
          ? "Search on Google Flights"
          : `Book on ${nameOfSeller(sanitizedDirect, "the airline's site")}`,
        url: sanitizedDirect,
        kind: "direct",
      },
    ];
  }

  const tfsUrl = buildGoogleFlightsTfsUrl({
    tripType: "round-trip",
    legs: [
      { originIata, destinationIata, date: startDate },
      {
        originIata: destinationIata,
        destinationIata: originIata,
        date: endDate,
      },
    ],
    travelers,
    currency,
  });
  const googleQuery = `Flights to ${destinationIata} from ${originIata} on ${startDate} through ${endDate} ${travelers} adults`;
  const googleFlightsUrl =
    tfsUrl ??
    `https://www.google.com/travel/flights?q=${encodeURIComponent(
      googleQuery
    )}&curr=${currency}`;

  return [
    {
      provider: "Google Flights",
      label: "Search on Google Flights",
      url: googleFlightsUrl,
      kind: "partner-search",
    },
  ];
}

/**
 * Builds exactly one accurate stay booking link (verified direct listing URL, Airbnb search for apartments, or property-targeted Booking.com search for hotels).
 */
export function buildStayBookingLinks(params: {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  travelers: number;
  currency: Currency;
  /** Only for a real listing; without it the link searches the area. */
  stayName?: string;
  stayType?: AccommodationType;
  neighborhood?: string;
  directUrl?: string;
}): BookingLink[] {
  const city = params.city.trim();
  const country = params.country.trim();
  const travelers = Math.max(1, Math.round(params.travelers));
  const { checkIn, checkOut, currency, directUrl, stayName, stayType, neighborhood } =
    params;

  const sanitizedDirect = sanitizeExternalUrl(directUrl);
  if (sanitizedDirect) {
    if (isAirbnbRoomUrl(sanitizedDirect)) {
      const formattedAirbnb =
        formatAirbnbRoomUrl(sanitizedDirect, checkIn, checkOut, travelers) ??
        sanitizedDirect;
      return [
        {
          provider: "Airbnb",
          label: "Book on Airbnb",
          url: formattedAirbnb,
          kind: "direct",
        },
      ];
    }

    const hostLower = (() => {
      try {
        return new URL(sanitizedDirect).hostname.toLowerCase();
      } catch {
        return "";
      }
    })();

    const directProvider = hostLower.includes("booking.com")
      ? "Booking.com"
      : hostLower.includes("google.")
        ? "Google Hotels"
        : nameOfSeller(sanitizedDirect, "Property Direct");

    const directLabel = hostLower.includes("booking.com")
      ? "Book on Booking.com"
      : hostLower.includes("google.")
        ? "Book on Google Hotels"
        : hostLower.includes("trivago.")
          ? "See the deal on trivago"
          : "Book Stay";

    return [
      {
        provider: directProvider,
        label: directLabel,
        url: sanitizedDirect,
        kind: "direct",
      },
    ];
  }

  const trimmedStayName = stayName?.trim();
  const trimmedNeighborhood =
    neighborhood?.trim() &&
    neighborhood.trim().toLowerCase() !== "central"
      ? neighborhood.trim()
      : undefined;
  const query =
    stayType === "airbnb-apartment"
      ? [
          "vacation rentals",
          trimmedNeighborhood ?? trimmedStayName,
          city,
          country,
        ]
          .filter(Boolean)
          .join(" ")
      : trimmedStayName
        ? [trimmedStayName, city, country].filter(Boolean).join(", ")
        : ["hotels", trimmedNeighborhood, city, country]
            .filter(Boolean)
            .join(" ");

  const googleHotelsUrl = `https://www.google.com/travel/hotels?q=${encodeURIComponent(
    query
  )}&checkin=${checkIn}&checkout=${checkOut}&adults=${travelers}&curr=${currency}&hl=en`;

  return [
    {
      provider: "Google Hotels",
      label: "Search on Google Hotels",
      url: googleHotelsUrl,
      kind: "partner-search",
    },
  ];
}

/**
 * Builds exactly one validated activity booking link (verified direct link or Google ticket search).
 */
export function buildActivityBookingLinks(params: {
  city: string;
  activityTitle: string;
  directUrl?: string;
}): BookingLink[] {
  const sanitizedDirect = sanitizeExternalUrl(params.directUrl);
  if (sanitizedDirect) {
    return [
      {
        provider: "Direct Venue",
        label: "Book Activity",
        url: sanitizedDirect,
        kind: "direct",
      },
    ];
  }

  const city = params.city.trim();
  const activityTitle = params.activityTitle.trim();
  const query = `${activityTitle} ${city} tickets`.trim();
  const googleTicketSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
    query
  )}&hl=en`;

  return [
    {
      provider: "Google",
      label: "Book Activity",
      url: googleTicketSearchUrl,
      kind: "partner-search",
    },
  ];
}

function extractDirectUrl(
  bookingLinks: BookingLink[] | undefined,
  sourceUrl?: string
): string | undefined {
  const directLink = bookingLinks?.find((link) => link.kind === "direct")?.url;
  return sanitizeExternalUrl(directLink) ?? sanitizeExternalUrl(sourceUrl);
}

function sanitizeSourceUrlOnPrice<
  T extends { price: { sourceUrl?: string } }
>(item: T): T["price"] {
  const sanitized = sanitizeExternalUrl(item.price.sourceUrl);
  const price = { ...item.price };
  if (sanitized) {
    price.sourceUrl = sanitized;
  } else {
    delete price.sourceUrl;
  }
  return price;
}

/**
 * Attaches verified pre-filled partner booking links across flight, stay, and activities,
 * and aligns resolved trip dates and duration with the trip brief.
 */
export function attachVerifiedBookingLinks(
  card: ItineraryCard,
  brief: TripBrief
): ItineraryCard {
  const resolved = resolveTripDates(brief);
  const durationDays = Math.min(30, Math.max(1, resolved.durationDays));

  const flightBookingRequestUrl = sanitizeExternalUrl(
    card.flight.bookingRequest?.url
  );
  const flightDirectUrl =
    card.flight.isLivePrice === true
      ? extractDirectUrl(card.flight.bookingLinks) ?? flightBookingRequestUrl
      : undefined;
  const sanitizedAirlineLogoUrl = sanitizeExternalUrl(
    card.flight.airlineLogoUrl
  );
  const sanitizedBookingRequest =
    card.flight.bookingRequest && flightBookingRequestUrl
      ? {
          ...card.flight.bookingRequest,
          url: flightBookingRequestUrl,
        }
      : undefined;

  const updatedFlight: FlightSummary = {
    ...card.flight,
    originIata: brief.originIata,
    destinationIata: card.destinationIata,
    departureDate: resolved.startDate,
    returnDate: resolved.endDate,
    ...(card.flight.flightNumber
      ? { flightNumber: card.flight.flightNumber }
      : {}),
    ...(card.flight.departureTime
      ? { departureTime: card.flight.departureTime }
      : {}),
    ...(card.flight.arrivalTime
      ? { arrivalTime: card.flight.arrivalTime }
      : {}),
    ...(sanitizedAirlineLogoUrl
      ? { airlineLogoUrl: sanitizedAirlineLogoUrl }
      : {}),
    ...(sanitizedBookingRequest
      ? { bookingRequest: sanitizedBookingRequest }
      : {}),
    ...(card.flight.isLivePrice !== undefined
      ? { isLivePrice: card.flight.isLivePrice }
      : {}),
    price: sanitizeSourceUrlOnPrice(card.flight),
    bookingLinks: buildFlightBookingLinks({
      originIata: brief.originIata,
      destinationIata: card.destinationIata,
      startDate: resolved.startDate,
      endDate: resolved.endDate,
      travelers: brief.travelers,
      currency: brief.currency,
      directUrl: flightDirectUrl,
    }),
  };
  if (!sanitizedAirlineLogoUrl) {
    delete updatedFlight.airlineLogoUrl;
  }
  if (!sanitizedBookingRequest) {
    delete updatedFlight.bookingRequest;
  }

  const normalizeStayOption = (stayItem: StaySummary): StaySummary => {
    const rawStayDirectUrl =
      stayItem.isLivePrice === true
        ? sanitizeExternalUrl(stayItem.directListingUrl) ??
          extractDirectUrl(stayItem.bookingLinks)
        : undefined;
    const formattedStayDirectUrl = rawStayDirectUrl
      ? formatAirbnbRoomUrl(
          rawStayDirectUrl,
          resolved.startDate,
          resolved.endDate,
          brief.travelers
        ) ?? rawStayDirectUrl
      : undefined;
    const sanitizedPhotos = stayItem.photos
      ?.map((photo) => sanitizeExternalUrl(photo))
      .filter((photo): photo is string => Boolean(photo));
    const normalizedStay: StaySummary = {
      ...stayItem,
      nights: durationDays,
      checkIn: resolved.startDate,
      checkOut: resolved.endDate,
      ...(typeof stayItem.rating === "number"
        ? { rating: Math.min(stayItem.ratingOutOf ?? 5, Math.max(0, stayItem.rating)) }
        : {}),
      ...(typeof stayItem.reviewCount === "number"
        ? { reviewCount: Math.max(0, Math.round(stayItem.reviewCount)) }
        : {}),
      ...(stayItem.badges?.length ? { badges: stayItem.badges } : {}),
      ...(sanitizedPhotos?.length ? { photos: sanitizedPhotos } : {}),
      ...(formattedStayDirectUrl
        ? { directListingUrl: formattedStayDirectUrl, isDirectListing: true }
        : { isDirectListing: false }),
      ...(stayItem.isLivePrice !== undefined
        ? { isLivePrice: stayItem.isLivePrice }
        : {}),
      price: sanitizeSourceUrlOnPrice(stayItem),
      bookingLinks: buildStayBookingLinks({
        city: card.destinationCity,
        country: card.destinationCountry,
        checkIn: resolved.startDate,
        checkOut: resolved.endDate,
        travelers: brief.travelers,
        currency: brief.currency,
        ...(stayItem.isLivePrice ? { stayName: stayItem.name } : {}),
        stayType: stayItem.type,
        neighborhood: stayItem.neighborhood,
        directUrl: formattedStayDirectUrl,
      }),
    };
    if (!sanitizedPhotos?.length) {
      delete normalizedStay.photos;
    }
    if (!formattedStayDirectUrl) {
      delete normalizedStay.directListingUrl;
    }
    return normalizedStay;
  };

  const updatedStay = normalizeStayOption(card.stay);
  const updatedStayOptions =
    card.stayOptions && card.stayOptions.length > 0
      ? card.stayOptions.map(normalizeStayOption)
      : undefined;

  const updatedActivities: ActivityItem[] =
    brief.includeActivities === false
      ? []
      : card.activities.map((activity) => ({
          ...activity,
          day: Math.min(30, durationDays + 1, Math.max(1, activity.day)),
          price: sanitizeSourceUrlOnPrice(activity),
          bookingLinks: buildActivityBookingLinks({
            city: card.destinationCity,
            activityTitle: activity.title,
            directUrl: undefined,
          }),
        }));

  const updatedDayByDay =
    brief.includeActivities === false
      ? card.dayByDay.map((dayPlan) => ({ ...dayPlan, activityIds: [] }))
      : card.dayByDay;

  const seenSourceUrls = new Set<string>();
  const sanitizedSources = card.sources.reduce<
    Array<{ title: string; url: string }>
  >((acc, source) => {
    const cleanUrl = sanitizeExternalUrl(source.url);
    if (!cleanUrl || seenSourceUrls.has(cleanUrl)) return acc;
    seenSourceUrls.add(cleanUrl);
    acc.push({
      title: source.title.trim() || new URL(cleanUrl).hostname,
      url: cleanUrl,
    });
    return acc;
  }, []);

  return {
    ...card,
    durationDays,
    travelers: brief.travelers,
    resolvedStartDate: resolved.startDate,
    resolvedEndDate: resolved.endDate,
    currency: brief.currency,
    flight: updatedFlight,
    stay: updatedStay,
    ...(updatedStayOptions ? { stayOptions: updatedStayOptions } : {}),
    activities: updatedActivities,
    dayByDay: updatedDayByDay,
    sources: sanitizedSources,
  };
}

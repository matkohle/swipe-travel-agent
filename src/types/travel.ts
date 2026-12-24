import { z } from "zod";
import { COUNTRY_CODES, isCountryCode } from "@/data/countries";

export const CurrencySchema = z.enum(["EUR", "USD", "GBP", "CNY"]);
export type Currency = z.infer<typeof CurrencySchema>;

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  CNY: "¥",
};

export const CURRENCY_RATES_FROM_EUR: Record<Currency, number> = {
  EUR: 1,
  USD: 1.09,
  GBP: 0.85,
  CNY: 7.85,
};

export function formatMoney(amount: number, currency: Currency): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  const rounded = Math.round(amount);
  return `${symbol}${rounded.toLocaleString("en-US")}`;
}

export const TravelStyleSchema = z.enum([
  "city-culture",
  "food-coffee",
  "nature-hiking",
  "beach-sun",
  "hidden-gems",
  "art-design",
  "nightlife",
  "relaxed-pace",
]);
export type TravelStyle = z.infer<typeof TravelStyleSchema>;

export const TRAVEL_STYLE_LABELS: Record<TravelStyle, string> = {
  "city-culture": "City & Culture",
  "food-coffee": "Food & Coffee",
  "nature-hiking": "Nature & Hiking",
  "beach-sun": "Beach & Sun",
  "hidden-gems": "Hidden Gems",
  "art-design": "Art & Design",
  nightlife: "Party & Nightlife",
  "relaxed-pace": "Relaxed Pace",
};

/** What a person asks for. Travel styles above are what Drift learns from swipes. Shared links store the position, so add new ones at the end. */
export const TripKindSchema = z.enum([
  "city",
  "beach",
  "party",
  "culture",
  "food",
  "nature",
  "shopping",
  "relaxing",
]);
export type TripKind = z.infer<typeof TripKindSchema>;

export const TRIP_KIND_LABELS: Record<TripKind, string> = {
  city: "City",
  beach: "Beach",
  party: "Party",
  culture: "Culture",
  food: "Food",
  nature: "Nature & adventure",
  shopping: "Shopping",
  relaxing: "Relaxing",
};

const KINDS_OF_STYLE: Record<TravelStyle, TripKind[]> = {
  "city-culture": ["city", "culture"],
  "food-coffee": ["food"],
  "nature-hiking": ["nature"],
  "beach-sun": ["beach"],
  "hidden-gems": [],
  "art-design": ["culture"],
  nightlife: ["party"],
  "relaxed-pace": ["relaxing"],
};

/** For trips and settings from before there were kinds. No style means shopping. */
export function kindsFromStyles(styles: TravelStyle[]): TripKind[] {
  return [...new Set(styles.flatMap((style) => KINDS_OF_STYLE[style]))];
}

export const RegionPreferenceSchema = z.enum([
  "anywhere",
  "europe",
  "asia",
  "north-america",
  "latin-america",
  "middle-east-africa",
  "oceania",
]);
export type RegionPreference = z.infer<typeof RegionPreferenceSchema>;

export const REGION_LABELS: Record<RegionPreference, string> = {
  anywhere: "Anywhere / Surprise me",
  europe: "Europe",
  asia: "Asia",
  "north-america": "North America",
  "latin-america": "Latin America",
  "middle-east-africa": "Middle East & Africa",
  oceania: "Oceania",
};

export const DislikeReasonSchema = z.enum([
  "too-far",
  "too-pricey",
  "been-there",
  "not-my-vibe",
]);
export type DislikeReason = z.infer<typeof DislikeReasonSchema>;

export const DISLIKE_REASON_LABELS: Record<DislikeReason, string> = {
  "too-far": "Too far",
  "too-pricey": "Too pricey",
  "been-there": "Been there",
  "not-my-vibe": "Not my vibe",
};

export const ClimateSchema = z.enum(["warm", "mild", "cool", "alpine"]);
export type Climate = z.infer<typeof ClimateSchema>;

export const CLIMATE_LABELS: Record<Climate, string> = {
  warm: "Warm & Sunny",
  mild: "Mild & Temperate",
  cool: "Crisp & Cool",
  alpine: "Alpine & Fresh",
};

export const PaceSchema = z.enum(["relaxed", "balanced", "active"]);
export type Pace = z.infer<typeof PaceSchema>;

export const PACE_LABELS: Record<Pace, string> = {
  relaxed: "Relaxed",
  balanced: "Balanced",
  active: "Active",
};

export const AccommodationTypeSchema = z.enum([
  "boutique-hotel",
  "airbnb-apartment",
  "design-hotel",
  "resort-villa",
]);
export type AccommodationType = z.infer<typeof AccommodationTypeSchema>;

export const ACCOMMODATION_LABELS: Record<AccommodationType, string> = {
  "boutique-hotel": "Boutique Hotel",
  "airbnb-apartment": "Airbnb Apartment",
  "design-hotel": "Design Hotel",
  "resort-villa": "Resort & Villa",
};

/** Used instead of a hotel name whenever no real listing was looked up. */
export const ComfortLevelSchema = z.enum(["simple", "comfortable", "special"]);
export type ComfortLevel = z.infer<typeof ComfortLevelSchema>;

export const COMFORT_LABELS: Record<ComfortLevel, string> = {
  simple: "Simple",
  comfortable: "Comfortable",
  special: "Special",
};

/* ---------- Google Auth & BYOK Vault Schemas ---------- */

export const GoogleUserSessionSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  picture: z.string().url().optional(),
  emailVerified: z.boolean().default(true),
  authMethod: z.enum(["oauth", "gis"]).default("gis"),
});
export type GoogleUserSession = z.infer<typeof GoogleUserSessionSchema>;

export const AuthSessionResponseSchema = z.object({
  authenticated: z.boolean(),
  user: GoogleUserSessionSchema.nullable(),
  googleOAuthServerReady: z.boolean(),
  googleClientId: z.string().nullable(),
  callbackUrl: z.string(),
  configurationError: z.string().optional(),
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const UserApiKeysSchema = z.object({
  geminiApiKey: z.string().trim().optional(),
  geminiModel: z.string().trim().optional(),
  deepseekApiKey: z.string().trim().optional(),
  serpApiKey: z.string().trim().optional(),
  searchApiKey: z.string().trim().optional(),
  apifyApiToken: z.string().trim().optional(),
});
export type UserApiKeys = z.infer<typeof UserApiKeysSchema>;

export const KeyTestProviderSchema = z.enum([
  "gemini",
  "deepseek",
  "serpapi",
  "searchapi",
  "apify",
]);
export type KeyTestProvider = z.infer<typeof KeyTestProviderSchema>;

export const KeyTestRequestSchema = z.object({
  provider: KeyTestProviderSchema,
  apiKey: z.string().trim().min(6),
  model: z.string().trim().optional(),
});
export type KeyTestRequest = z.infer<typeof KeyTestRequestSchema>;

export const KeyTestResponseSchema = z.object({
  ok: z.boolean(),
  provider: KeyTestProviderSchema,
  modelUsed: z.string().optional(),
  detail: z.string(),
  latencyMs: z.number().nonnegative(),
});
export type KeyTestResponse = z.infer<typeof KeyTestResponseSchema>;

/* ---------- Trip Brief & Taste Profile ---------- */

export const MIN_BUDGET = 50;
export const MAX_BUDGET = 50_000;

/** Settings stored before trip kinds existed have travel styles instead. */
function readOldTravelStyles(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || "tripKinds" in raw) return raw;
  const styles = z
    .object({ travelStyles: z.array(TravelStyleSchema) })
    .safeParse(raw);
  return styles.success
    ? { ...raw, tripKinds: kindsFromStyles(styles.data.travelStyles) }
    : raw;
}

export const TripBriefSchema = z.preprocess(readOldTravelStyles, z.object({
  originCity: z.string().trim().min(2).max(100),
  originIata: z
    .string()
    .trim()
    .length(3)
    .transform((val) => val.toUpperCase()),
  /** Optional. Without it nothing is filtered or compared with a budget. */
  totalBudget: z.number().min(MIN_BUDGET).max(MAX_BUDGET).optional(),
  currency: CurrencySchema,
  timeframeMode: z.enum(["exact", "flexible"]),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  flexibleDays: z.number().int().min(2).max(21),
  flexibleWindow: z.string().trim().min(2).max(60),
  travelers: z.number().int().min(1).max(10),
  preferredRegion: RegionPreferenceSchema.default("anywhere"),
  /** Empty means anything. */
  tripKinds: z.array(TripKindSchema).default([]),
  includeActivities: z.boolean().default(true),
  /** Only used by the "A to B with stopover" search. */
  destinationIata: z.string().regex(/^[A-Z]{3}$/).optional(),
  minStopoverNights: z.number().int().min(1).max(10).optional(),
  maxStopoverNights: z.number().int().min(1).max(10).optional(),
}));
export type TripBrief = z.infer<typeof TripBriefSchema>;

export const SwipeSignalSchema = z.object({
  destination: z.string(),
  action: z.enum(["save", "pass"]),
  reason: DislikeReasonSchema.optional(),
  timestamp: z.string(),
});
export type SwipeSignal = z.infer<typeof SwipeSignalSchema>;

export const LearnedTasteProfileSchema = z.object({
  version: z.literal(1),
  totalSwipes: z.number().int().min(0),
  rightSwipes: z.number().int().min(0),
  leftSwipes: z.number().int().min(0),
  styleScores: z.record(TravelStyleSchema, z.number()),
  climateScores: z.record(ClimateSchema, z.number()),
  paceScores: z.record(PaceSchema, z.number()),
  accommodationScores: z.record(AccommodationTypeSchema, z.number()),
  budgetSplitPreference: z.object({
    flightWeight: z.number().min(0).max(1),
    stayWeight: z.number().min(0).max(1),
    activitiesWeight: z.number().min(0).max(1),
  }),
  dislikeReasonCounts: z.record(DislikeReasonSchema, z.number().int().min(0)),
  excludedDestinations: z.array(z.string()),
  savedDestinationIds: z.array(z.string()),
  recentSignals: z.array(SwipeSignalSchema),
});
export type LearnedTasteProfile = z.infer<typeof LearnedTasteProfileSchema>;

/* ---------- Itineraries & Live Travel Entities ---------- */

export const BookingLinkSchema = z.object({
  provider: z.string().min(1),
  label: z.string().min(1),
  url: z.string().url(),
  kind: z.enum(["direct", "partner-search"]),
});
export type BookingLink = z.infer<typeof BookingLinkSchema>;

/** Where a price comes from. Only the first two were ever looked up. */
export const PriceBasisSchema = z.enum(["live", "recent-fare", "estimate"]);
export type PriceBasis = z.infer<typeof PriceBasisSchema>;

export const PriceSchema = z
  .object({
    low: z.number().nonnegative(),
    high: z.number().nonnegative(),
    /** One figure between low and high, for adding up, sorting and comparing. */
    amount: z.number().nonnegative(),
    currency: CurrencySchema,
    basis: PriceBasisSchema,
    sourceLabel: z.string().min(1),
    /** When the price was looked up. Estimates have none. */
    checkedAt: z.string().min(1).optional(),
    sourceUrl: z.string().url().optional(),
  })
  .refine((p) => p.low <= p.amount && p.amount <= p.high, {
    message: "A price must lie between its low and its high.",
  })
  .refine((p) => (p.basis === "estimate") === (p.checkedAt === undefined), {
    message: "Looked-up prices need a date, estimates must not have one.",
  });
export type Price = z.infer<typeof PriceSchema>;

export const FlightBookingRequestSchema = z.object({
  url: z.string().url(),
  postData: z.string().optional(),
  bookWith: z.string().min(1),
  price: z.number().nonnegative().optional(),
  isAirlineDirect: z.boolean().optional(),
});
export type FlightBookingRequest = z.infer<typeof FlightBookingRequestSchema>;

export const FlightLegRequestSchema = z.object({
  originIata: z.string().regex(/^[A-Z]{3}$/),
  destinationIata: z.string().regex(/^[A-Z]{3}$/),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type FlightLegRequest = z.infer<typeof FlightLegRequestSchema>;

/** A round trip has two legs (out and back), a one-way has one, multi-city has two or more. */
export const FlightSearchSpecSchema = z.object({
  tripType: z.enum(["round-trip", "one-way", "multi-city"]),
  legs: z.array(FlightLegRequestSchema).min(1).max(4),
  travelers: z.number().int().min(1).max(10),
  currency: CurrencySchema,
});
export type FlightSearchSpec = z.infer<typeof FlightSearchSpecSchema>;

/** Everything needed to look up a real booking link later, when the user asks for it. */
export const FlightBookingLookupSchema = z.object({
  provider: z.enum(["serpapi", "searchapi"]),
  tokenKind: z.enum(["departure", "booking"]),
  token: z.string().min(1).max(8000),
  search: FlightSearchSpecSchema,
});
export type FlightBookingLookup = z.infer<typeof FlightBookingLookupSchema>;

export const FlightBookingResponseSchema = z.object({
  options: z.array(FlightBookingRequestSchema).min(1),
  /** True when each option books only part of the trip. */
  separateTickets: z.boolean(),
  searchesUsed: z.number().int().nonnegative(),
});
export type FlightBookingResponse = z.infer<typeof FlightBookingResponseSchema>;

export const FlightSummarySchema = z.object({
  airline: z.string().min(1),
  routeSummary: z.string().min(1),
  /** Missing when no specific flight is known. */
  stops: z.number().int().min(0).max(3).optional(),
  durationText: z.string().min(1),
  originIata: z.string().min(3).max(4),
  destinationIata: z.string().min(3).max(4),
  departureDate: z.string(),
  returnDate: z.string(),
  flightNumber: z.string().optional(),
  departureTime: z.string().optional(),
  arrivalTime: z.string().optional(),
  airlineLogoUrl: z.string().url().optional(),
  bookingRequest: FlightBookingRequestSchema.optional(),
  bookingLookup: FlightBookingLookupSchema.optional(),
  isLivePrice: z.boolean().optional(),
  price: PriceSchema,
  bookingLinks: z.array(BookingLinkSchema).min(1),
});
export type FlightSummary = z.infer<typeof FlightSummarySchema>;

export const StaySummarySchema = z.object({
  /** A real listing, or e.g. "Comfortable stay in Cedofeita" when `comfortLevel` is set. */
  name: z.string().min(1),
  comfortLevel: ComfortLevelSchema.optional(),
  type: AccommodationTypeSchema,
  neighborhood: z.string().min(1),
  nights: z.number().int().min(1).max(30),
  rooms: z.number().int().min(1).max(10).optional(),
  /** For the whole group, so all rooms together. */
  nightlyRate: z.number().nonnegative(),
  checkIn: z.string(),
  checkOut: z.string(),
  highlights: z.array(z.string()).default([]),
  rating: z.number().min(0).max(10).optional(),
  /** The scale of `rating` as the source shows it. Missing means 5. */
  ratingOutOf: z.literal(10).optional(),
  /** Who sells it at this price, e.g. "Booking.com". */
  seller: z.string().optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  badges: z.array(z.string()).optional(),
  photos: z.array(z.string().url()).optional(),
  directListingUrl: z.string().url().optional(),
  isDirectListing: z.boolean().optional(),
  isLivePrice: z.boolean().optional(),
  price: PriceSchema,
  bookingLinks: z.array(BookingLinkSchema).min(1),
});
export type StaySummary = z.infer<typeof StaySummarySchema>;

export const ActivityItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  day: z.number().int().min(1).max(30),
  timeOfDay: z.enum(["Morning", "Afternoon", "Evening"]),
  durationText: z.string().min(1),
  description: z.string().min(1),
  price: PriceSchema,
  bookingLinks: z.array(BookingLinkSchema).min(1),
});
export type ActivityItem = z.infer<typeof ActivityItemSchema>;

export const DayPlanSchema = z.object({
  day: z.number().int().min(1).max(30),
  /** Set when the entry covers several days, e.g. free ones. */
  lastDay: z.number().int().min(2).max(30).optional(),
  title: z.string().min(1),
  summary: z.string().min(1),
  neighborhoods: z.array(z.string()).default([]),
  activityIds: z.array(z.string()).default([]),
});
export type DayPlan = z.infer<typeof DayPlanSchema>;

export const GroundingModeSchema = z.enum([
  "live-kiwi",
  "live-trivago",
  "live-serpapi",
  "live-searchapi",
  "live-apify",
  "live-google-search",
  "live-deepseek-search",
  "live-tavily-search",
  "offline-demo",
]);
export type GroundingMode = z.infer<typeof GroundingModeSchema>;

export const ItineraryCardSchema = z.object({
  id: z.string().min(1),
  destinationCity: z.string().min(1),
  destinationCountry: z.string().min(1),
  destinationIata: z.string().min(3).max(4),
  region: RegionPreferenceSchema,
  tagline: z.string().min(1),
  durationDays: z.number().int().min(1).max(30),
  travelers: z.number().int().min(1).max(10),
  resolvedStartDate: z.string(),
  resolvedEndDate: z.string(),
  currency: CurrencySchema,
  estimatedTotal: z.number().nonnegative(),
  /** Budget minus total. Missing when the trip was found without a budget. */
  budgetDelta: z.number().optional(),
  vibeTags: z.array(z.string()).min(1).max(6),
  styles: z.array(TravelStyleSchema).min(1),
  /** Missing on trips saved before kinds existed; read it with `kindsOf`. */
  kinds: z.array(TripKindSchema).optional(),
  climate: ClimateSchema,
  pace: PaceSchema,
  honestTradeOff: z.string().min(1),
  whyThisFits: z.string().min(1),
  isWildcard: z.boolean().default(false),
  wildcardReason: z.string().optional(),
  heroImageUrl: z.string().min(1),
  heroImageFallbackUrl: z.string().optional(),
  heroImageAlt: z.string().min(1),
  heroAccentColor: z.string().default("#0071ec"),
  flight: FlightSummarySchema,
  stay: StaySummarySchema,
  stayOptions: z.array(StaySummarySchema).min(1).max(8).optional(),
  activities: z.array(ActivityItemSchema).default([]),
  dayByDay: z.array(DayPlanSchema).min(1),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string().url(),
      })
    )
    .default([]),
  /** Set only when at least one price was looked up. */
  checkedAt: z.string().optional(),
  providerUsed: z.enum(["gemini", "deepseek", "demo"]),
  groundingMode: GroundingModeSchema,
});
export type ItineraryCard = z.infer<typeof ItineraryCardSchema>;

export function kindsOf(card: Pick<ItineraryCard, "kinds" | "styles">): TripKind[] {
  return card.kinds?.length ? card.kinds : kindsFromStyles(card.styles);
}

export const AIProviderChoiceSchema = z.enum(["auto", "gemini", "deepseek"]);
export type AIProviderChoice = z.infer<typeof AIProviderChoiceSchema>;

/** Kiwi.com and trivago need no key. The others use a key of the person or the server. */
export const LiveTravelEngineSchema = z.enum([
  "kiwi",
  "trivago",
  "serpapi",
  "searchapi",
  "apify",
]);
export type LiveTravelEngine = z.infer<typeof LiveTravelEngineSchema>;

export const ProviderStatusSchema = z.object({
  configured: z.array(z.enum(["gemini", "deepseek"])),
  defaultProvider: z.enum(["gemini", "deepseek", "demo"]),
  envProvider: AIProviderChoiceSchema,
  hasTavily: z.boolean(),
  liveModeAvailable: z.boolean(),
  liveTravelEngines: z.array(LiveTravelEngineSchema).default([]),
  googleOAuthConfigured: z.boolean().default(false),
  googleClientId: z.string().optional(),
  defaultGeminiModel: z.string().default("gemini-3.5-flash-lite"),
});
export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

export const ItineraryDiagnosticsSchema = z.object({
  aiProvider: z.string(),
  travelDataEngine: z.string(),
  livePriceCount: z.number().int().nonnegative(),
  directListingCount: z.number().int().nonnegative(),
  searchesUsed: z.number().int().nonnegative().optional(),
  warningDetail: z.string().optional(),
});
export type ItineraryDiagnostics = z.infer<typeof ItineraryDiagnosticsSchema>;

export const GenerateItinerariesRequestSchema = z.object({
  brief: TripBriefSchema,
  tasteProfile: LearnedTasteProfileSchema.optional(),
  excludeDestinations: z.array(z.string()).default([]),
  /** ISO codes of countries the person has been to and does not want to see. */
  excludeCountries: z
    .array(z.string().refine(isCountryCode, "Unknown country code"))
    .max(COUNTRY_CODES.length)
    .optional(),
  count: z.number().int().min(1).max(5).default(4),
  preferredProvider: AIProviderChoiceSchema.optional(),
  batchIndex: z.number().int().min(0).default(0),
});
export type GenerateItinerariesRequest = z.infer<
  typeof GenerateItinerariesRequestSchema
>;

export const GenerateItinerariesResponseSchema = z.object({
  itineraries: z.array(ItineraryCardSchema),
  providerUsed: z.enum(["gemini", "deepseek", "demo"]),
  groundingMode: GroundingModeSchema,
  generatedAt: z.string(),
  notice: z.string().optional(),
  diagnostics: ItineraryDiagnosticsSchema.optional(),
});
export type GenerateItinerariesResponse = z.infer<
  typeof GenerateItinerariesResponseSchema
>;

/* ---------- Stopover Search (A to B with a stop of a few days) ---------- */

export const PlaceSchema = z.object({
  iata: z.string().regex(/^[A-Z]{3}$/),
  city: z.string().min(1).max(100),
  country: z.string().min(1).max(100),
});
export type Place = z.infer<typeof PlaceSchema>;

export const StopoverRequestSchema = z
  .object({
    origin: PlaceSchema,
    destination: PlaceSchema,
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    totalNights: z.number().int().min(3).max(21),
    travelers: z.number().int().min(1).max(9),
    totalBudget: z.number().min(MIN_BUDGET).max(MAX_BUDGET).optional(),
    currency: CurrencySchema,
    minStopoverNights: z.number().int().min(1).max(10).default(1),
    maxStopoverNights: z.number().int().min(1).max(10).default(4),
  })
  .refine((req) => req.origin.iata !== req.destination.iata, {
    message: "Start and destination must be different.",
  })
  .refine((req) => req.minStopoverNights <= req.maxStopoverNights, {
    message: "Minimum stopover nights cannot exceed the maximum.",
  })
  .refine((req) => req.minStopoverNights < req.totalNights, {
    message: "The stopover must be shorter than the whole trip.",
  });
export type StopoverRequest = z.infer<typeof StopoverRequestSchema>;

/** Where a price came from. The AI model is deliberately not a possible source. */
export const StopoverPriceSourceSchema = z.enum(["live", "demo"]);

export const StopoverFlightSchema = z.object({
  leg: FlightLegRequestSchema,
  airline: z.string(),
  stops: z.number().int().nonnegative().optional(),
  durationText: z.string(),
});
export type StopoverFlight = z.infer<typeof StopoverFlightSchema>;

export const StopoverTicketSchema = z.object({
  /** Undefined for a multi-city ticket that covers the whole trip. */
  leg: FlightLegRequestSchema.optional(),
  price: z.number().nonnegative(),
  bookingLookup: FlightBookingLookupSchema.optional(),
  searchUrl: z.string().url(),
});
export type StopoverTicket = z.infer<typeof StopoverTicketSchema>;

export const StopoverStaySchema = z.object({
  name: z.string(),
  totalPrice: z.number().nonnegative(),
  nights: z.number().int().positive(),
  url: z.string().url().optional(),
});
export type StopoverStay = z.infer<typeof StopoverStaySchema>;

export const StopoverOptionSchema = z.object({
  id: z.string(),
  stopover: PlaceSchema,
  direction: z.enum(["outbound", "return"]),
  legs: z.array(FlightLegRequestSchema).length(3),
  nightsAtStopover: z.number().int().positive(),
  nightsAtDestination: z.number().int().positive(),
  ticketType: z.enum(["multi-city", "separate"]),
  tickets: z.array(StopoverTicketSchema).min(1).max(3),
  flightPrice: z.number().nonnegative(),
  /** The other way of ticketing the same flights, when it was priced too. */
  alternativeFlightPrice: z.number().nonnegative().optional(),
  firstFlight: StopoverFlightSchema,
  stopoverStay: StopoverStaySchema.optional(),
  /** Option minus direct trip: negative means cheaper than the direct trip. */
  flightDifference: z.number().optional(),
  addedStayCost: z.number().nonnegative().optional(),
  /** Cost of the destination nights this option no longer needs. */
  destinationStaySaved: z.number().nonnegative().optional(),
  netDifference: z.number().optional(),
  /** Flights plus every stay that could be priced. */
  totalCost: z.number().nonnegative(),
  isFullyPriced: z.boolean(),
  detourPercent: z.number().int().nonnegative(),
  reason: z.string(),
  reasonSource: z.enum(["ai", "route"]),
});
export type StopoverOption = z.infer<typeof StopoverOptionSchema>;

export const StopoverResponseSchema = z.object({
  request: StopoverRequestSchema,
  baseline: z
    .object({
      flightPrice: z.number().nonnegative(),
      airline: z.string(),
      stops: z.number().int().nonnegative().optional(),
      durationText: z.string(),
      ticket: StopoverTicketSchema,
      destinationStay: StopoverStaySchema.optional(),
      totalCost: z.number().nonnegative(),
    })
    .nullable(),
  options: z.array(StopoverOptionSchema),
  /** Null when there is no direct price to compare with. */
  beatsBaseline: z.boolean().nullable(),
  priceSource: StopoverPriceSourceSchema,
  searchesUsed: z.number().int().nonnegative(),
  searchLimit: z.number().int().nonnegative(),
  /** Missing for demo prices, which are estimates. */
  checkedAt: z.string().optional(),
  issues: z.array(z.string()),
});
export type StopoverResponse = z.infer<typeof StopoverResponseSchema>;

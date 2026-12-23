import { z } from "zod";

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
  nightlife: "Nightlife",
  "relaxed-pace": "Relaxed Pace",
};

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

export const TripBriefSchema = z.object({
  originCity: z.string().trim().min(2).max(100),
  originIata: z
    .string()
    .trim()
    .length(3)
    .transform((val) => val.toUpperCase()),
  totalBudget: z.number().min(200).max(50000),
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
  travelStyles: z.array(TravelStyleSchema).default([]),
  includeActivities: z.boolean().default(true),
});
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

export const PriceEstimateSchema = z.object({
  amount: z.number().nonnegative(),
  currency: CurrencySchema,
  isEstimate: z.boolean().default(true),
  sourceLabel: z.string().min(1),
  checkedAt: z.string().min(1),
  sourceUrl: z.string().url().optional(),
});
export type PriceEstimate = z.infer<typeof PriceEstimateSchema>;

export const FlightBookingRequestSchema = z.object({
  url: z.string().url(),
  postData: z.string().optional(),
  bookWith: z.string().min(1),
  price: z.number().nonnegative().optional(),
  isAirlineDirect: z.boolean().optional(),
});
export type FlightBookingRequest = z.infer<typeof FlightBookingRequestSchema>;

export const FlightSummarySchema = z.object({
  airline: z.string().min(1),
  routeSummary: z.string().min(1),
  stops: z.number().int().min(0).max(3),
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
  isLivePrice: z.boolean().optional(),
  price: PriceEstimateSchema,
  bookingLinks: z.array(BookingLinkSchema).min(1),
});
export type FlightSummary = z.infer<typeof FlightSummarySchema>;

export const StaySummarySchema = z.object({
  name: z.string().min(1),
  type: AccommodationTypeSchema,
  neighborhood: z.string().min(1),
  nights: z.number().int().min(1).max(30),
  nightlyRate: z.number().nonnegative(),
  checkIn: z.string(),
  checkOut: z.string(),
  highlights: z.array(z.string()).default([]),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  badges: z.array(z.string()).optional(),
  photos: z.array(z.string().url()).optional(),
  directListingUrl: z.string().url().optional(),
  isDirectListing: z.boolean().optional(),
  isLivePrice: z.boolean().optional(),
  price: PriceEstimateSchema,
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
  price: PriceEstimateSchema,
  bookingLinks: z.array(BookingLinkSchema).min(1),
});
export type ActivityItem = z.infer<typeof ActivityItemSchema>;

export const DayPlanSchema = z.object({
  day: z.number().int().min(1).max(30),
  title: z.string().min(1),
  summary: z.string().min(1),
  neighborhoods: z.array(z.string()).default([]),
  activityIds: z.array(z.string()).default([]),
});
export type DayPlan = z.infer<typeof DayPlanSchema>;

export const GroundingModeSchema = z.enum([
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
  budgetDelta: z.number(),
  vibeTags: z.array(z.string()).min(1).max(6),
  styles: z.array(TravelStyleSchema).min(1),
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
  stayOptions: z.array(StaySummarySchema).min(1).max(3).optional(),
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
  checkedAt: z.string(),
  providerUsed: z.enum(["gemini", "deepseek", "demo"]),
  groundingMode: GroundingModeSchema,
});
export type ItineraryCard = z.infer<typeof ItineraryCardSchema>;

export const AIProviderChoiceSchema = z.enum(["auto", "gemini", "deepseek"]);
export type AIProviderChoice = z.infer<typeof AIProviderChoiceSchema>;

export const LiveTravelEngineSchema = z.enum(["serpapi", "searchapi", "apify"]);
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
  warningDetail: z.string().optional(),
});
export type ItineraryDiagnostics = z.infer<typeof ItineraryDiagnosticsSchema>;

export const GenerateItinerariesRequestSchema = z.object({
  brief: TripBriefSchema,
  tasteProfile: LearnedTasteProfileSchema.optional(),
  excludeDestinations: z.array(z.string()).default([]),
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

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

export const FlightSummarySchema = z.object({
  airline: z.string().min(1),
  routeSummary: z.string().min(1),
  stops: z.number().int().min(0).max(3),
  durationText: z.string().min(1),
  originIata: z.string().min(3).max(4),
  destinationIata: z.string().min(3).max(4),
  departureDate: z.string(),
  returnDate: z.string(),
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

export const ProviderStatusSchema = z.object({
  configured: z.array(z.enum(["gemini", "deepseek"])),
  defaultProvider: z.enum(["gemini", "deepseek", "demo"]),
  envProvider: AIProviderChoiceSchema,
  hasTavily: z.boolean(),
  liveModeAvailable: z.boolean(),
});
export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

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
});
export type GenerateItinerariesResponse = z.infer<
  typeof GenerateItinerariesResponseSchema
>;

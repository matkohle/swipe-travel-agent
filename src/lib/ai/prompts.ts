import { countryName } from "@/data/countries";
import {
  attachVerifiedBookingLinks,
  resolveTripDates,
  sanitizeExternalUrl,
} from "@/lib/booking/links";
import { resolveDestinationHeroImage } from "@/lib/constants/images";
import type { LiveSearchSnippet } from "@/lib/search/liveSearch";
import { leaveOutCountries } from "@/lib/preferences/beenThere";
import { estimateActivity } from "@/lib/pricing/activity";
import { describeOpenFlight, estimateFlight } from "@/lib/pricing/flight";
import { aiPrice } from "@/lib/pricing/price";
import { buildComfortStays, defaultStay, roomsFor } from "@/lib/pricing/stay";
import { maxReasonableFlightMinutes } from "@/lib/search/geo";
import { isReasonableFlight } from "@/lib/search/providers/googleFlights";
import {
  ACCOMMODATION_LABELS,
  CLIMATE_LABELS,
  ComfortLevelSchema,
  ItineraryCardSchema,
  PACE_LABELS,
  REGION_LABELS,
  TRAVEL_STYLE_LABELS,
  TRIP_KIND_LABELS,
  TripKindSchema,
  type AccommodationType,
  type ActivityItem,
  type Climate,
  type ComfortLevel,
  type DayPlan,
  type GenerateItinerariesRequest,
  type GroundingMode,
  type ItineraryCard,
  type LearnedTasteProfile,
  type Pace,
  type RegionPreference,
  type TravelStyle,
  type TripBrief,
} from "@/types/travel";
import { z } from "zod";

const VALID_STYLES = new Set<TravelStyle>([
  "city-culture",
  "food-coffee",
  "nature-hiking",
  "beach-sun",
  "hidden-gems",
  "art-design",
  "nightlife",
  "relaxed-pace",
]);

const VALID_CLIMATES = new Set<Climate>(["warm", "mild", "cool", "alpine"]);
const VALID_PACES = new Set<Pace>(["relaxed", "balanced", "active"]);
const VALID_REGIONS = new Set<RegionPreference>([
  "anywhere",
  "europe",
  "asia",
  "north-america",
  "latin-america",
  "middle-east-africa",
  "oceania",
]);
const VALID_ACCOMMODATIONS = new Set<AccommodationType>([
  "boutique-hotel",
  "airbnb-apartment",
  "design-hotel",
  "resort-villa",
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asCleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replaceAll(/[^0-9.-]/g, "");
    if (!cleaned) return undefined;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function rankEntries<T extends string>(
  scores: Record<T, number>,
  labels: Record<T, string>
): { liked: string[]; disliked: string[] } {
  const entries = (Object.entries(scores) as Array<[T, number]>).filter(
    ([, score]) => Number.isFinite(score) && score !== 0
  );

  const liked = [...entries]
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([key, score]) => `${labels[key] ?? key} (${score.toFixed(1)})`);

  const disliked = [...entries]
    .filter(([, score]) => score < 0)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 4)
    .map(([key, score]) => `${labels[key] ?? key} (${score.toFixed(1)})`);

  return { liked, disliked };
}

function summarizeTasteProfile(profile?: LearnedTasteProfile): string {
  if (!profile || profile.totalSwipes === 0) {
    return "No prior swipe history yet — rely on the user's explicit brief and style chips.";
  }

  const styles = rankEntries(profile.styleScores, TRAVEL_STYLE_LABELS);
  const climates = rankEntries(profile.climateScores, CLIMATE_LABELS);
  const paces = rankEntries(profile.paceScores, PACE_LABELS);
  const stays = rankEntries(
    profile.accommodationScores,
    ACCOMMODATION_LABELS
  );

  const reasonEntries = Object.entries(profile.dislikeReasonCounts)
    .filter(([, count]) => count > 0)
    .map(([reason, count]) => `${reason}: ${count}`);

  const recentSignals = profile.recentSignals
    .slice(-8)
    .map(
      (sig) =>
        `${sig.destination} -> ${sig.action}${
          sig.reason ? ` (${sig.reason})` : ""
        }`
    );

  const lines = [
    `Swipes recorded: ${profile.totalSwipes} (${profile.rightSwipes} saved, ${profile.leftSwipes} passed).`,
    `Top liked styles: ${styles.liked.length ? styles.liked.join(", ") : "None yet"}.`,
    `Disliked styles: ${styles.disliked.length ? styles.disliked.join(", ") : "None"}.`,
    `Climate affinity: liked [${climates.liked.join(", ") || "none"}], avoided [${climates.disliked.join(", ") || "none"}].`,
    `Pace affinity: liked [${paces.liked.join(", ") || "none"}], avoided [${paces.disliked.join(", ") || "none"}].`,
    `Stay affinity: liked [${stays.liked.join(", ") || "none"}], avoided [${stays.disliked.join(", ") || "none"}].`,
    `Pass reasons: ${reasonEntries.length ? reasonEntries.join(", ") : "None"}.`,
    `Recent swipe signals: ${recentSignals.length ? recentSignals.join(" | ") : "None"}.`,
  ];

  if (profile.dislikeReasonCounts["too-far"] > 0) {
    lines.push(
      "Important tuning: User previously passed options for being 'too-far' — favor shorter flight times or non-stop/1-stop routes."
    );
  }
  if (profile.dislikeReasonCounts["too-pricey"] > 0) {
    lines.push(
      "Important tuning: User previously passed options for being 'too-pricey' — choose destinations that are cheaper to reach and to stay in. Do not lower any price."
    );
  }

  return lines.join("\n");
}

function buildCombinedExclusions(req: GenerateItinerariesRequest): string[] {
  const combined = [
    ...req.excludeDestinations,
    ...(req.tasteProfile?.excludedDestinations ?? []),
  ];
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const raw of combined) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(clean);
  }

  return unique;
}

/**
 * Builds the system instruction and structured user prompt enforcing S0 hard constraints,
 * S1 preferences, S2 taste profile signals, wildcard composition, and anti-hallucination rules.
 */
export function buildItineraryPrompt(
  req: GenerateItinerariesRequest,
  resolvedDates: { startDate: string; endDate: string; durationDays: number },
  webSnippets?: LiveSearchSnippet[],
  options?: {
    requestedCount?: number;
    /** Places that were already chosen and only need a plan. */
    only?: Array<{ city: string; country: string; iata: string }>;
  }
): { systemInstruction: string; userPrompt: string } {
  const { brief, batchIndex } = req;
  const only = options?.only ?? [];
  const targetCount =
    only.length || Math.min(8, Math.max(1, options?.requestedCount ?? req.count));
  const exclusions = buildCombinedExclusions(req);
  const highConfidenceCount = targetCount > 1 ? targetCount - 1 : 1;
  const includeWildcard = targetCount > 1 && only.length === 0;

  const { totalBudget, currency } = brief;
  const budgetRule =
    totalBudget !== undefined
      ? `Use the ${totalBudget} ${currency} budget only to choose destinations. `
      : "";

  const systemInstruction = `You are Drift's senior travel discovery planner and pricing analyst.
Your job is to propose realistic, distinctive, bookable trip concepts grounded in real flight corridors, real neighborhoods, and realistic market pricing.

OUTPUT FORMAT RULES:
- Return ONLY a single valid JSON object matching { "itineraries": [ ... ] }.
- Do NOT wrap the response in prose, commentary, or citations outside the JSON object.

ANTI-HALLUCINATION & PRICING HONESTY RULES:
1. NEVER invent booking confirmation numbers, PNR codes, exact seat numbers, or guaranteed live ticket prices.
2. Prices are estimates in ${brief.currency}. Write what the flight, room or ticket typically costs on the market. If you are not sure, omit the price: the app has its own estimate.
3. NEVER use placeholder, example.com, or localhost URLs. NEVER name a hotel or listing: describe stays only by comfort level and area.
4. THE BUDGET NEVER SETS A PRICE: ${budgetRule}The same trip must get the same price for any budget. Never lower a price to make a trip fit, and never raise one to use the budget up. Prefer destinations whose typical total fits the budget, if there is one; if few do, propose the cheapest ones with their real typical prices.
5. REASONABLE FLIGHTS ONLY: NEVER propose flights with 2+ stops, layovers over 3 hours, or 18h-20h detours for short/medium routes. Propose only convenient nonstop (0 stops) or realistic 1-stop connections.
6. Always provide a candid "honestTradeOff" (exactly 1 concise sentence naming a real compromise like a 1-stop flight, shoulder-season rain risk, compact room size, or transit distance) and a tailored "whyThisFits" (1-2 sentences tying the trip to the brief and taste signals). Neither may quote a price or a budget amount.

REQUIRED JSON SCHEMA FOR EACH ELEMENT IN "itineraries":
{
  "destinationCity": string,
  "destinationCountry": string,
  "destinationIata": string (3-letter uppercase airport IATA code, e.g. "LIS"),
  "region": "europe" | "asia" | "north-america" | "latin-america" | "middle-east-africa" | "oceania",
  "tagline": string (5-10 words capturing the trip's editorial vibe),
  "vibeTags": string[] (3 to 5 concise tags),
  "styles": Array<"city-culture" | "food-coffee" | "nature-hiking" | "beach-sun" | "hidden-gems" | "art-design" | "nightlife" | "relaxed-pace">,
  "kinds": Array<"city" | "beach" | "party" | "culture" | "food" | "nature" | "shopping" | "relaxing"> (what the trip is really good for, best first),
  "climate": "warm" | "mild" | "cool" | "alpine",
  "pace": "relaxed" | "balanced" | "active",
  "honestTradeOff": string (1 concise sentence),
  "whyThisFits": string (1-2 concise sentences),
  "isWildcard": boolean,
  "wildcardReason": string (required when isWildcard is true; omit otherwise),
  "heroImageUrl"?: string (optional verified HTTPS image URL from search results only),
  "flight": {
    "stops": number (MUST be 0 or 1 — never 2+ stops),
    "durationText": string (e.g. "2h 15m" or "7h 15m"),
    "price"?: { "amount": number (typical round-trip fare for ALL travelers in ${brief.currency}) }
  },
  "stayOptions": Array<{
    "comfortLevel": "simple" | "comfortable" | "special",
    "type": "boutique-hotel" | "airbnb-apartment" | "design-hotel" | "resort-villa",
    "neighborhood": string (a real area of the city),
    "nightlyRate"?: number (typical price for ONE double room and ONE night in ${brief.currency})
  }> (exactly one entry per comfort level),
  "activities": ${
    brief.includeActivities
      ? `Array<{
    "id": string (e.g. "act-1"),
    "title": string,
    "day": number (integer 1..${resolvedDates.durationDays}),
    "timeOfDay": "Morning" | "Afternoon" | "Evening",
    "durationText": string (e.g. "2.5 hrs"),
    "description": string (1 concise sentence),
    "price"?: { "amount": number (typical total for ALL travelers in ${brief.currency}) }
  }> (3 to 6 curated activities spread across the days)`
      : `[] (MUST be an empty array because includeActivities is OFF)`
  },
  "dayByDay": Array<{
    "day": number (1..${resolvedDates.durationDays}),
    "title": string,
    "summary": string,
    "neighborhoods": string[],
    "activityIds": string[]
  }> (exactly ${resolvedDates.durationDays} day plans)
}`;

  const kindLabels = brief.tripKinds.length
    ? `${brief.tripKinds.map((kind) => TRIP_KIND_LABELS[kind]).join(", ")} — every destination must suit at least one of these`
    : "Anything";

  const snippetsSection =
    webSnippets && webSnippets.length > 0
      ? `\nLIVE WEB SEARCH SNIPPETS (use to ground destination choices, carriers, neighborhoods, and typical price levels):\n${webSnippets
          .slice(0, 12)
          .map(
            (s, i) => `[${i + 1}] ${s.title} (${s.url})\n    ${s.snippet}`
          )
          .join("\n")}\n`
      : "";

  const userPrompt = `Plan batch #${batchIndex + 1} with exactly ${targetCount} distinct destination itineraries.

S0 HARD CONSTRAINTS (STRICTLY MANDATORY):
- Origin Hub: ${brief.originCity} (${brief.originIata})
- Total Budget Ceiling: ${
    totalBudget !== undefined
      ? `${totalBudget} ${currency} for ALL ${brief.travelers} traveler(s) combined (flights + stay${brief.includeActivities ? " + activities" : ""}). Choose destinations with it, never prices.`
      : "none given"
  }
- Travelers: ${brief.travelers} adult(s)
- Dates & Duration: ${resolvedDates.startDate} to ${resolvedDates.endDate} (${resolvedDates.durationDays} nights / days), timeframe mode: ${brief.timeframeMode}, window note: "${brief.flexibleWindow}"
- Include Activities: ${brief.includeActivities ? "ON (include 3-6 specific experiences and typical ticket costs)" : "OFF (set activities: [])"}
- Excluded Destinations (NEVER suggest any of these cities): ${exclusions.length > 0 ? exclusions.join(", ") : "None"}
- Excluded Countries (NEVER suggest a destination in any of these): ${req.excludeCountries?.length ? req.excludeCountries.map(countryName).join(", ") : "None"}

S1 EXPLICIT PREFERENCES:
- Preferred Region: ${brief.preferredRegion} (${REGION_LABELS[brief.preferredRegion]}) ${
    brief.preferredRegion === "anywhere"
      ? "— offer geographic variety across regions while preferring destinations that fit the budget."
      : `— all ${highConfidenceCount} high-confidence pick(s) MUST be in ${REGION_LABELS[brief.preferredRegion]}.`
  }
- Kinds of Trip: ${kindLabels}

S2 LEARNED TASTE PROFILE:
${summarizeTasteProfile(req.tasteProfile)}

BATCH COMPOSITION:
${
  only.length > 0
    ? `- The destinations are already chosen. Plan exactly these and no others, all with "isWildcard": false: ${only.map(({ city, country, iata }) => `${city}, ${country} (${iata})`).join("; ")}.`
    : `- Generate ${highConfidenceCount} high-confidence match(es) with "isWildcard": false.`
}
${
  includeWildcard
    ? `- Generate 1 exploratory wildcard pick with "isWildcard": true and a compelling "wildcardReason" explaining why it stretches discovery in an exciting way while still honoring S0 hard constraints (origin, travelers, dates, exclusions, includeActivities).`
    : ""
}
- Every destination in this batch must be a different city and distinct from all excluded destinations.
${snippetsSection}
Return ONLY the JSON object { "itineraries": [...] }.`;

  return { systemInstruction, userPrompt };
}

function stripMarkdownFences(text: string): string[] {
  const candidates: string[] = [];
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match[1]?.trim()) {
      candidates.push(match[1].trim());
    }
  }

  candidates.sort((a, b) => b.length - a.length);
  return candidates;
}

function extractBalancedJsonSlice(text: string): string | null {
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  let start = -1;

  if (firstObj !== -1 && firstArr !== -1) {
    start = Math.min(firstObj, firstArr);
  } else {
    start = Math.max(firstObj, firstArr);
  }

  if (start === -1) return null;

  const openChar = text[start];
  const closeChar = openChar === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

function extractRawItineraryArray(rawText: string): unknown[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const attempts = [trimmed, ...stripMarkdownFences(trimmed)];

  for (const candidate of attempts) {
    const parsed = tryParseCandidate(candidate);
    if (parsed) return parsed;

    const sliced = extractBalancedJsonSlice(candidate);
    if (sliced) {
      const parsedSlice = tryParseCandidate(sliced);
      if (parsedSlice) return parsedSlice;
    }
  }

  return [];
}

function tryParseCandidate(candidate: string): unknown[] | null {
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;

    const obj = asRecord(parsed);
    if (!obj) return null;

    for (const key of ["itineraries", "cards", "destinations", "results"]) {
      if (Array.isArray(obj[key])) {
        return obj[key] as unknown[];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeRegion(
  rawRegion: unknown,
  fallback: RegionPreference
): RegionPreference {
  const str = asCleanString(rawRegion)?.toLowerCase() ?? "";
  if (VALID_REGIONS.has(str as RegionPreference)) {
    return str as RegionPreference;
  }

  if (str.includes("europe")) return "europe";
  if (str.includes("asia")) return "asia";
  if (str.includes("north") && str.includes("america")) return "north-america";
  if (
    str.includes("latin") ||
    str.includes("south america") ||
    str.includes("central america") ||
    str.includes("caribbean")
  ) {
    return "latin-america";
  }
  if (str.includes("middle east") || str.includes("africa")) {
    return "middle-east-africa";
  }
  if (str.includes("oceania") || str.includes("australia")) return "oceania";

  return fallback;
}

function normalizeStyles(rawStyles: unknown): TravelStyle[] {
  const list = Array.isArray(rawStyles) ? rawStyles : [];
  const resolved: TravelStyle[] = [];

  for (const item of list) {
    const lower = asCleanString(item)?.toLowerCase();
    if (!lower) continue;

    let mapped: TravelStyle | undefined;
    if (VALID_STYLES.has(lower as TravelStyle)) {
      mapped = lower as TravelStyle;
    } else if (lower.includes("food") || lower.includes("coffee") || lower.includes("culinary")) {
      mapped = "food-coffee";
    } else if (lower.includes("nature") || lower.includes("hik") || lower.includes("mountain")) {
      mapped = "nature-hiking";
    } else if (lower.includes("beach") || lower.includes("sun") || lower.includes("coast")) {
      mapped = "beach-sun";
    } else if (lower.includes("hidden") || lower.includes("gem")) {
      mapped = "hidden-gems";
    } else if (lower.includes("art") || lower.includes("design") || lower.includes("arch")) {
      mapped = "art-design";
    } else if (lower.includes("night")) {
      mapped = "nightlife";
    } else if (lower.includes("relax") || lower.includes("slow")) {
      mapped = "relaxed-pace";
    } else if (lower.includes("city") || lower.includes("cultur") || lower.includes("histor")) {
      mapped = "city-culture";
    }

    if (mapped && !resolved.includes(mapped)) {
      resolved.push(mapped);
    }
  }

  if (resolved.length > 0) return resolved;
  return ["city-culture"];
}

function normalizeClimate(rawClimate: unknown): Climate {
  const lower = asCleanString(rawClimate)?.toLowerCase() ?? "";
  if (VALID_CLIMATES.has(lower as Climate)) return lower as Climate;
  if (lower.includes("warm") || lower.includes("hot") || lower.includes("sunny") || lower.includes("tropical")) {
    return "warm";
  }
  if (lower.includes("alpine") || lower.includes("mountain") || lower.includes("snow")) {
    return "alpine";
  }
  if (lower.includes("cool") || lower.includes("crisp") || lower.includes("cold")) {
    return "cool";
  }
  return "mild";
}

function normalizePace(rawPace: unknown): Pace {
  const lower = asCleanString(rawPace)?.toLowerCase() ?? "";
  if (VALID_PACES.has(lower as Pace)) return lower as Pace;
  if (lower.includes("relax") || lower.includes("slow")) return "relaxed";
  if (lower.includes("active") || lower.includes("fast") || lower.includes("packed")) {
    return "active";
  }
  return "balanced";
}

function normalizeAccommodation(rawType: unknown): AccommodationType {
  const lower = asCleanString(rawType)?.toLowerCase() ?? "";
  if (VALID_ACCOMMODATIONS.has(lower as AccommodationType)) {
    return lower as AccommodationType;
  }
  if (lower.includes("airbnb") || lower.includes("apartment") || lower.includes("loft")) {
    return "airbnb-apartment";
  }
  if (lower.includes("design")) return "design-hotel";
  if (lower.includes("resort") || lower.includes("villa")) return "resort-villa";
  return "boutique-hotel";
}

function normalizeTimeOfDay(
  rawTime: unknown
): "Morning" | "Afternoon" | "Evening" {
  const lower = asCleanString(rawTime)?.toLowerCase() ?? "";
  if (lower.includes("morn")) return "Morning";
  if (lower.includes("even") || lower.includes("night")) return "Evening";
  return "Afternoon";
}

function extractIata(rawIata: unknown): string | null {
  const str = asCleanString(rawIata)?.toUpperCase();
  if (!str) return null;
  if (/^[A-Z]{3,4}$/.test(str)) return str;
  const match = /\b([A-Z]{3})\b/.exec(str);
  return match ? match[1] : null;
}

/** The figure the model wrote, or undefined if it left the price out. */
function extractAmount(rawPrice: unknown): number | undefined {
  const record = asRecord(rawPrice);
  const amount = record
    ? (asNumber(record.amount) ??
      asNumber(record.total) ??
      asNumber(record.estimate) ??
      asNumber(record.value))
    : asNumber(rawPrice);
  return amount !== undefined && amount >= 0 ? amount : undefined;
}

/** What the model wrote for one room and night, per comfort level. */
function readRoomNightRates(
  options: Record<string, unknown>[],
  roomNights: number
): Partial<Record<ComfortLevel, number>> {
  const rates: Partial<Record<ComfortLevel, number>> = {};
  for (const option of options) {
    const level = ComfortLevelSchema.safeParse(
      asCleanString(option.comfortLevel)?.toLowerCase()
    );
    const total = extractAmount(option.price ?? option.estimatedCost);
    const rate =
      extractAmount(option.nightlyRate) ??
      (total !== undefined ? total / roomNights : undefined);
    if (level.success && rate) rates[level.data] = rate;
  }
  return rates;
}

function normalizeActivitiesList(
  rawActivities: unknown,
  durationDays: number,
  brief: TripBrief,
  place: { city: string; country: string },
  cardIndex: number
): ActivityItem[] {
  if (!brief.includeActivities || !Array.isArray(rawActivities)) {
    return [];
  }

  const result: ActivityItem[] = [];

  for (let i = 0; i < rawActivities.length; i++) {
    const rec = asRecord(rawActivities[i]);
    if (!rec) continue;

    const title = asCleanString(rec.title) ?? asCleanString(rec.name);
    if (!title) continue;

    const rawDay = asNumber(rec.day) ?? (i % durationDays) + 1;
    const day = Math.min(durationDays, Math.max(1, Math.round(rawDay)));
    const amount = extractAmount(rec.price ?? rec.cost);

    result.push({
      id: asCleanString(rec.id) ?? `act-${cardIndex + 1}-${i + 1}`,
      title,
      day,
      timeOfDay: normalizeTimeOfDay(rec.timeOfDay),
      durationText: asCleanString(rec.durationText) ?? "2 hrs",
      description: asCleanString(rec.description) ?? title,
      price:
        amount !== undefined
          ? aiPrice(amount, brief.currency)
          : estimateActivity({
              ...place,
              travelers: brief.travelers,
              currency: brief.currency,
            }),
      bookingLinks: [
        {
          provider: "GetYourGuide",
          label: "GetYourGuide",
          url: `https://www.getyourguide.com/s/?q=${encodeURIComponent(title)}`,
          kind: "partner-search",
        },
      ],
    });
  }

  return result;
}

function normalizeDayPlans(
  rawDays: unknown,
  durationDays: number,
  destinationCity: string,
  neighborhood: string,
  activities: ActivityItem[],
  includeActivities: boolean
): DayPlan[] {
  const byDay = new Map<number, DayPlan>();

  if (Array.isArray(rawDays)) {
    for (const item of rawDays) {
      const rec = asRecord(item);
      if (!rec) continue;
      const dayNum = asNumber(rec.day);
      if (!dayNum) continue;
      const day = Math.min(durationDays, Math.max(1, Math.round(dayNum)));
      if (byDay.has(day)) continue;

      const neighborhoods = Array.isArray(rec.neighborhoods)
        ? rec.neighborhoods
            .map(asCleanString)
            .filter((n): n is string => Boolean(n))
        : [neighborhood];

      const activityIds = includeActivities
        ? (Array.isArray(rec.activityIds)
            ? rec.activityIds
                .map(asCleanString)
                .filter((id): id is string => Boolean(id))
            : activities.filter((a) => a.day === day).map((a) => a.id))
        : [];

      byDay.set(day, {
        day,
        title: asCleanString(rec.title) ?? `Day ${day} in ${destinationCity}`,
        summary:
          asCleanString(rec.summary) ??
          `Explore ${neighborhoods[0] ?? neighborhood} at an unhurried pace.`,
        neighborhoods: neighborhoods.length ? neighborhoods : [neighborhood],
        activityIds,
      });
    }
  }

  const plans: DayPlan[] = [];
  for (let d = 1; d <= durationDays; d++) {
    const existing = byDay.get(d);
    if (existing) {
      plans.push(existing);
    } else {
      const dayActs = includeActivities
        ? activities.filter((a) => a.day === d)
        : [];
      plans.push({
        day: d,
        title:
          d === 1
            ? `Arrival & ${neighborhood}`
            : d === durationDays
              ? `Final Morning & Departure`
              : `${destinationCity} Discovery Day ${d}`,
        summary:
          dayActs.length > 0
            ? dayActs.map((a) => a.title).join(" · ")
            : `Local coffee, neighborhood walks around ${neighborhood}, and flexible exploration.`,
        neighborhoods: [neighborhood],
        activityIds: dayActs.map((a) => a.id),
      });
    }
  }

  return plans;
}

/**
 * Parses raw LLM text output into schema-validated ItineraryCards with resolved hero imagery,
 * prices marked as estimates, comfort levels instead of hotel names, verified partner booking links, and recalculated totals.
 */
export function parseRawModelItineraries(
  rawText: string,
  brief: TripBrief,
  meta: {
    providerUsed: "gemini" | "deepseek";
    groundingMode: GroundingMode;
    sources: Array<{ title: string; url: string }>;
  }
): ItineraryCard[] {
  const rawItems = extractRawItineraryArray(rawText);
  if (rawItems.length === 0) return [];

  const resolvedDates = resolveTripDates(brief);
  const durationDays = Math.min(30, Math.max(1, resolvedDates.durationDays));
  const sanitizedMetaSources = meta.sources
    .map((s) => {
      const url = sanitizeExternalUrl(s.url);
      if (!url) return null;
      return {
        title: s.title.trim() || new URL(url).hostname,
        url,
      };
    })
    .filter((s): s is { title: string; url: string } => s !== null);

  const validCards: ItineraryCard[] = [];
  const batchStamp = Date.now().toString(36);

  for (let idx = 0; idx < rawItems.length; idx++) {
    const rec = asRecord(rawItems[idx]);
    if (!rec) continue;

    const destinationCity =
      asCleanString(rec.destinationCity) ?? asCleanString(rec.city);
    const destinationCountry =
      asCleanString(rec.destinationCountry) ?? asCleanString(rec.country);
    const destinationIata = extractIata(
      rec.destinationIata ?? rec.iata ?? asRecord(rec.flight)?.destinationIata
    );

    if (!destinationCity || !destinationCountry || !destinationIata) {
      continue;
    }

    const region = normalizeRegion(rec.region, brief.preferredRegion);
    const rawFlight = asRecord(rec.flight) ?? {};
    const rawStay = asRecord(rec.stay) ?? {};
    const rawStayOptionsList = Array.isArray(rec.stayOptions)
      ? rec.stayOptions
          .map(asRecord)
          .filter((item): item is Record<string, unknown> => item !== null)
      : [];

    const rawStops = asNumber(rawFlight.stops);
    const stops =
      rawStops === undefined
        ? undefined
        : Math.min(3, Math.max(0, Math.round(rawStops)));
    const durationText =
      asCleanString(rawFlight.durationText) ?? "Varies by route";
    if (
      !isReasonableFlight({
        stops: stops ?? 1,
        durationText,
        maxTotalMinutes: maxReasonableFlightMinutes(
          brief.originIata,
          destinationIata
        ),
      })
    ) {
      continue;
    }

    const writtenFare = extractAmount(
      rawFlight.price ?? rawFlight.estimatedCost
    );
    const flightPrice = writtenFare
      ? aiPrice(writtenFare, brief.currency)
      : estimateFlight({
          originIata: brief.originIata,
          destinationIata,
          ...(region !== "anywhere" ? { destinationRegion: region } : {}),
          departureDate: resolvedDates.startDate,
          travelers: brief.travelers,
          currency: brief.currency,
        });

    const place = { city: destinationCity, country: destinationCountry };
    const stayRecords =
      rawStayOptionsList.length > 0 ? rawStayOptionsList : [rawStay];
    const mainStay =
      stayRecords.find((stay) => stay.comfortLevel === "comfortable") ??
      stayRecords[0];
    const neighborhood =
      asCleanString(mainStay.neighborhood) ?? `${destinationCity} Center`;
    const stayOptions = buildComfortStays({
      ...place,
      neighborhood,
      type: normalizeAccommodation(mainStay.type),
      checkIn: resolvedDates.startDate,
      checkOut: resolvedDates.endDate,
      nights: durationDays,
      travelers: brief.travelers,
      currency: brief.currency,
      aiRoomNightRates: readRoomNightRates(
        stayRecords,
        durationDays * roomsFor(brief.travelers)
      ),
    });
    const stay = defaultStay(stayOptions);

    const activities = normalizeActivitiesList(
      rec.activities,
      durationDays,
      brief,
      place,
      idx
    );

    const dayByDay = normalizeDayPlans(
      rec.dayByDay,
      durationDays,
      destinationCity,
      neighborhood,
      activities,
      brief.includeActivities
    );

    const rawTags = Array.isArray(rec.vibeTags)
      ? rec.vibeTags
          .map(asCleanString)
          .filter((tag): tag is string => Boolean(tag))
          .slice(0, 6)
      : [];
    const vibeTags = rawTags.length > 0 ? rawTags : ["Curated Escape"];

    const isWildcard = Boolean(rec.isWildcard);
    const wildcardReason = isWildcard
      ? asCleanString(rec.wildcardReason) ??
        `Wildcard discovery pick pairing ${destinationCity} with your travel style.`
      : undefined;

    const rawHeroUrl = asCleanString(rec.heroImageUrl);
    const hero = resolveDestinationHeroImage(
      destinationCity,
      destinationCountry,
      destinationIata,
      region,
      rawHeroUrl
    );

    const rawCardSources = Array.isArray(rec.sources)
      ? rec.sources
          .map((item) => {
            const sRec = asRecord(item);
            if (!sRec) return null;
            const url = sanitizeExternalUrl(asCleanString(sRec.url));
            if (!url) return null;
            return {
              title: asCleanString(sRec.title) ?? new URL(url).hostname,
              url,
            };
          })
          .filter((s): s is { title: string; url: string } => s !== null)
      : [];

    const estimatedTotal =
      flightPrice.amount +
      stay.price.amount +
      activities.reduce((sum, item) => sum + item.price.amount, 0);
    const kinds = z.array(TripKindSchema).safeParse(rec.kinds);

    const candidateCard: ItineraryCard = {
      id: `${meta.providerUsed}-${destinationIata.toLowerCase()}-${idx + 1}-${batchStamp}`,
      destinationCity,
      destinationCountry,
      destinationIata,
      region,
      tagline:
        asCleanString(rec.tagline) ??
        `${durationDays} nights in ${destinationCity}`,
      durationDays,
      travelers: brief.travelers,
      resolvedStartDate: resolvedDates.startDate,
      resolvedEndDate: resolvedDates.endDate,
      currency: brief.currency,
      estimatedTotal,
      ...(brief.totalBudget !== undefined
        ? { budgetDelta: Math.round(brief.totalBudget - estimatedTotal) }
        : {}),
      vibeTags,
      styles: normalizeStyles(rec.styles),
      ...(kinds.success && kinds.data.length > 0 ? { kinds: kinds.data } : {}),
      climate: normalizeClimate(rec.climate),
      pace: normalizePace(rec.pace),
      honestTradeOff:
        asCleanString(rec.honestTradeOff) ??
        "Seasonal flight and stay pricing; check the final price on the booking site.",
      whyThisFits:
        asCleanString(rec.whyThisFits) ??
        `Matches your departure from ${brief.originCity} and preferred travel rhythm.`,
      isWildcard,
      ...(wildcardReason ? { wildcardReason } : {}),
      heroImageUrl: hero.url,
      heroImageFallbackUrl: hero.fallbackUrl,
      heroImageAlt: `${destinationCity}, ${destinationCountry}`,
      heroAccentColor: hero.accentColor,
      // The model cannot check an airline, a flight number or a time.
      flight: describeOpenFlight(
        {
          airline: "Airline open",
          routeSummary: `${brief.originIata} → ${destinationIata}`,
          durationText,
          originIata: brief.originIata,
          destinationIata,
          departureDate: resolvedDates.startDate,
          returnDate: resolvedDates.endDate,
          price: flightPrice,
          bookingLinks: [
            {
              provider: "Google Flights",
              label: "Book Flight",
              url: "https://www.google.com/travel/flights",
              kind: "partner-search",
            },
          ],
        },
        region
      ),
      stay,
      stayOptions,
      activities,
      dayByDay,
      sources: [...rawCardSources, ...sanitizedMetaSources],
      providerUsed: meta.providerUsed,
      groundingMode: meta.groundingMode,
    };

    const hydrated = attachVerifiedBookingLinks(candidateCard, brief);
    const validated = ItineraryCardSchema.safeParse(hydrated);

    if (validated.success) {
      validCards.push(validated.data);
    } else {
      console.warn(
        `[Drift AI] Skipped malformed itinerary for ${destinationCity}:`,
        validated.error.issues.map((issue) => issue.message).join("; ")
      );
    }
  }

  return validCards;
}

/**
 * Deduplicates generated itineraries by city and strictly enforces S0 excludedDestinations.
 */
export function filterValidUniqueItineraries(
  cards: ItineraryCard[],
  req: GenerateItinerariesRequest
): ItineraryCard[] {
  const excludedSet = new Set(
    buildCombinedExclusions(req).map((city) => city.toLowerCase())
  );
  const seenCities = new Set<string>();

  return leaveOutCountries(cards, req.excludeCountries ?? []).filter((card) => {
    const cityKey = card.destinationCity.trim().toLowerCase();
    if (!cityKey || excludedSet.has(cityKey) || seenCities.has(cityKey)) {
      return false;
    }
    seenCities.add(cityKey);
    return true;
  });
}

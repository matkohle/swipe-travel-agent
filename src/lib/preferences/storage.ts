import { z } from "zod";
import { isCountryCode } from "@/data/countries";
import { renewPastDates } from "@/lib/preferences/tripDates";
import { readSavedTrip } from "@/lib/pricing/migrate";
import {
  AccommodationTypeSchema,
  AIProviderChoiceSchema,
  ClimateSchema,
  DislikeReasonSchema,
  ItineraryCardSchema,
  LearnedTasteProfileSchema,
  PaceSchema,
  TravelStyleSchema,
  TripBriefSchema,
  UserApiKeysSchema,
  type AIProviderChoice,
  type ItineraryCard,
  type LearnedTasteProfile,
  type TripBrief,
  type UserApiKeys,
} from "@/types/travel";

export const STORAGE_KEYS = {
  brief: "drift:brief:v1",
  taste: "drift:taste:v1",
  saved: "drift:saved:v1",
  provider: "drift:provider:v1",
  onboarded: "drift:onboarded:v1",
  apiKeys: "drift:api-keys:v1",
  googleClientId: "drift:google-client-id:v1",
} as const;

export type UserStorageSlot =
  | "brief"
  | "taste"
  | "saved"
  | "provider"
  | "onboarded"
  | "apiKeys"
  | "keySetup"
  | "beenThere"
  | "search"
  | "layover"
  | "prices"
  | "feed"
  | "view"
  | "keySync";

const SLOT_SUFFIXES: Record<UserStorageSlot, string> = {
  brief: "brief:v1",
  taste: "taste:v1",
  saved: "saved:v1",
  provider: "provider:v1",
  onboarded: "onboarded:v1",
  apiKeys: "api-keys:v1",
  beenThere: "been-there:v1",
  keySetup: "key-setup:v1",
  search: "search:v1",
  layover: "layover:v1",
  prices: "prices:v1",
  feed: "feed:v1",
  view: "view:v1",
  keySync: "key-sync:v1",
};

export const DEFAULT_TRIP_BRIEF: TripBrief = {
  originCity: "Munich",
  originIata: "MUC",
  totalBudget: 1800,
  currency: "EUR",
  timeframeMode: "flexible",
  flexibleDays: 4,
  flexibleWindow: "Next 3 months",
  travelers: 2,
  preferredRegion: "anywhere",
  tripKinds: [],
  includeActivities: true,
};

function createZeroScoreMap<K extends string>(
  keys: readonly K[]
): Record<K, number> {
  return keys.reduce<Record<K, number>>((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {} as Record<K, number>);
}

/**
 * Creates a clean initial LearnedTasteProfile with zeroed scores across all
 * styles, climates, paces, accommodation types, and dislike reasons.
 */
export function createInitialTasteProfile(): LearnedTasteProfile {
  return {
    version: 1,
    totalSwipes: 0,
    rightSwipes: 0,
    leftSwipes: 0,
    styleScores: createZeroScoreMap(TravelStyleSchema.options),
    climateScores: createZeroScoreMap(ClimateSchema.options),
    paceScores: createZeroScoreMap(PaceSchema.options),
    accommodationScores: createZeroScoreMap(AccommodationTypeSchema.options),
    budgetSplitPreference: {
      flightWeight: 0.34,
      stayWeight: 0.48,
      activitiesWeight: 0.18,
    },
    dislikeReasonCounts: createZeroScoreMap(DislikeReasonSchema.options),
    excludedDestinations: [],
    savedDestinationIds: [],
    recentSignals: [],
  };
}

/**
 * Derives a deterministic, account-isolated storage prefix from a Google email.
 * Without an email it is `"drift"`: the data of a visitor who is not signed in.
 */
export function getUserScope(email?: string | null): string {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) {
    return "drift";
  }
  return `drift:u:${encodeURIComponent(normalized)}`;
}

/**
 * Resolves the full localStorage key for a given per-user slot and optional Google email.
 */
export function getScopedStorageKey(
  slot: UserStorageSlot,
  email?: string | null
): string {
  return `${getUserScope(email)}:${SLOT_SUFFIXES[slot]}`;
}

/**
 * Safely reads and JSON-parses a value from localStorage on the client.
 * Returns `fallback` (or `null` when omitted) during SSR or on parse/storage errors.
 */
export function readStoredJson(key: string): unknown;
export function readStoredJson<T>(key: string, fallback: T): T;
export function readStoredJson<T>(key: string, fallback?: T): T | unknown {
  const defaultValue = fallback === undefined ? null : fallback;
  if (typeof window === "undefined") {
    return defaultValue;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) {
      return defaultValue;
    }
    return JSON.parse(raw) as unknown;
  } catch {
    return defaultValue;
  }
}

/**
 * Safely serializes and persists a JSON value to localStorage.
 */
export function writeStoredJson(key: string, value: unknown): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely removes a key from localStorage.
 */
export function removeStoredKey(key: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors (e.g. private browsing quota restrictions)
  }
}

const BooleanFlagSchema = z.boolean();
const SavedTripsArraySchema = ItineraryCardSchema.array();
const GoogleClientIdSchema = z.string().trim().max(300);

export function hasStoredTripBrief(email?: string | null): boolean {
  const raw = readStoredJson(getScopedStorageKey("brief", email));
  return TripBriefSchema.safeParse(raw).success;
}

export function loadTripBrief(email?: string | null): TripBrief {
  const raw = readStoredJson(getScopedStorageKey("brief", email));
  const parsed = TripBriefSchema.safeParse(raw);
  return parsed.success ? renewPastDates(parsed.data) : DEFAULT_TRIP_BRIEF;
}

export function saveTripBrief(
  brief: TripBrief,
  email?: string | null
): boolean {
  const parsed = TripBriefSchema.safeParse(brief);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("brief", email), parsed.data);
}

export function loadTasteProfile(email?: string | null): LearnedTasteProfile {
  const raw = readStoredJson(getScopedStorageKey("taste", email));
  const parsed = LearnedTasteProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : createInitialTasteProfile();
}

export function saveTasteProfile(
  profile: LearnedTasteProfile,
  email?: string | null
): boolean {
  const parsed = LearnedTasteProfileSchema.safeParse(profile);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("taste", email), parsed.data);
}

export function loadSavedTrips(email?: string | null): ItineraryCard[] {
  const raw = readStoredJson(getScopedStorageKey("saved", email));
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => readSavedTrip(item) ?? []);
}

export function saveSavedTrips(
  trips: ItineraryCard[],
  email?: string | null
): boolean {
  const parsed = SavedTripsArraySchema.safeParse(trips);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("saved", email), parsed.data);
}

export function loadPreferredProvider(
  email?: string | null
): AIProviderChoice {
  const raw = readStoredJson(getScopedStorageKey("provider", email));
  const parsed = AIProviderChoiceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "auto";
}

export function savePreferredProvider(
  provider: AIProviderChoice,
  email?: string | null
): boolean {
  const parsed = AIProviderChoiceSchema.safeParse(provider);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("provider", email), parsed.data);
}

const BeenThereSchema = z.object({
  countries: z
    .array(z.unknown())
    .transform((items) => [
      ...new Set(items.filter((item): item is string => typeof item === "string" && isCountryCode(item))),
    ]),
  /** Only suggest places in countries that are not marked. */
  onlyNew: z.boolean(),
});
export type BeenThere = z.infer<typeof BeenThereSchema>;

export const NOT_BEEN_ANYWHERE: BeenThere = { countries: [], onlyNew: false };

export function hasStoredBeenThere(email?: string | null): boolean {
  const raw = readStoredJson(getScopedStorageKey("beenThere", email));
  return BeenThereSchema.safeParse(raw).success;
}

export function loadBeenThere(email?: string | null): BeenThere {
  const raw = readStoredJson(getScopedStorageKey("beenThere", email));
  const parsed = BeenThereSchema.safeParse(raw);
  return parsed.success ? parsed.data : NOT_BEEN_ANYWHERE;
}

export function saveBeenThere(
  beenThere: BeenThere,
  email?: string | null
): boolean {
  const parsed = BeenThereSchema.safeParse(beenThere);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("beenThere", email), parsed.data);
}

export function loadOnboarded(email?: string | null): boolean {
  const raw = readStoredJson(getScopedStorageKey("onboarded", email));
  const parsed = BooleanFlagSchema.safeParse(raw);
  return parsed.success ? parsed.data : false;
}

export function saveOnboarded(
  onboarded: boolean,
  email?: string | null
): boolean {
  const parsed = BooleanFlagSchema.safeParse(onboarded);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(getScopedStorageKey("onboarded", email), parsed.data);
}

/** Deletes everything Drift stores for one account, or for the visitor (null), in this browser. */
export function deleteUserData(email: string | null): void {
  for (const slot of Object.keys(SLOT_SUFFIXES) as UserStorageSlot[]) {
    removeStoredKey(getScopedStorageKey(slot, email));
  }
}

export function loadKeySetupDone(email?: string | null): boolean {
  return readStoredJson(getScopedStorageKey("keySetup", email)) === true;
}

export function saveKeySetupDone(email?: string | null): boolean {
  return writeStoredJson(getScopedStorageKey("keySetup", email), true);
}

/**
 * Normalizes a UserApiKeys object by trimming values and omitting blank entries.
 */
export function normalizeUserApiKeys(keys: UserApiKeys): UserApiKeys {
  const parsed = UserApiKeysSchema.safeParse(keys);
  if (!parsed.success) {
    return {};
  }

  const clean: UserApiKeys = {};
  const data = parsed.data;
  if (data.geminiApiKey) clean.geminiApiKey = data.geminiApiKey;
  if (data.geminiModel) clean.geminiModel = data.geminiModel;
  if (data.deepseekApiKey) clean.deepseekApiKey = data.deepseekApiKey;
  if (data.serpApiKey) clean.serpApiKey = data.serpApiKey;
  if (data.searchApiKey) clean.searchApiKey = data.searchApiKey;
  if (data.apifyApiToken) clean.apifyApiToken = data.apifyApiToken;
  return clean;
}

export function loadApiKeys(email?: string | null): UserApiKeys {
  const raw = readStoredJson(getScopedStorageKey("apiKeys", email));
  const parsed = UserApiKeysSchema.safeParse(raw);
  return parsed.success ? normalizeUserApiKeys(parsed.data) : {};
}

export function saveApiKeys(
  keys: UserApiKeys,
  email?: string | null
): boolean {
  const parsed = UserApiKeysSchema.safeParse(keys);
  if (!parsed.success) {
    return false;
  }
  const normalized = normalizeUserApiKeys(parsed.data);
  const key = getScopedStorageKey("apiKeys", email);
  if (Object.keys(normalized).length === 0) {
    removeStoredKey(key);
    return true;
  }
  return writeStoredJson(key, normalized);
}

export function clearApiKeys(email?: string | null): void {
  removeStoredKey(getScopedStorageKey("apiKeys", email));
}

/**
 * Reads the pre-auth global Google Web Client ID stored on this browser.
 */
export function loadCustomGoogleClientId(): string {
  const rawJson = readStoredJson(STORAGE_KEYS.googleClientId);
  const parsed = GoogleClientIdSchema.safeParse(rawJson);
  if (parsed.success) {
    return parsed.data;
  }
  if (typeof window !== "undefined") {
    try {
      const rawText = window.localStorage.getItem(STORAGE_KEYS.googleClientId);
      if (rawText) {
        const plainParsed = GoogleClientIdSchema.safeParse(rawText);
        if (plainParsed.success && !rawText.startsWith("{")) {
          return plainParsed.data;
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return "";
}

/**
 * Persists a custom Google Web Client ID globally across refreshes before sign-in.
 */
export function saveCustomGoogleClientId(
  clientId: string | null | undefined
): boolean {
  const normalized = (clientId ?? "").trim();
  if (!normalized) {
    removeStoredKey(STORAGE_KEYS.googleClientId);
    return true;
  }
  const parsed = GoogleClientIdSchema.safeParse(normalized);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.googleClientId, parsed.data);
}

export function clearCustomGoogleClientId(): void {
  removeStoredKey(STORAGE_KEYS.googleClientId);
}

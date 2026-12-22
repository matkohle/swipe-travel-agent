import { z } from "zod";
import {
  AccommodationTypeSchema,
  AIProviderChoiceSchema,
  ClimateSchema,
  ItineraryCardSchema,
  LearnedTasteProfileSchema,
  PaceSchema,
  DislikeReasonSchema,
  TravelStyleSchema,
  TripBriefSchema,
  type AIProviderChoice,
  type ItineraryCard,
  type LearnedTasteProfile,
  type TripBrief,
} from "@/types/travel";

export const STORAGE_KEYS = {
  brief: "drift:brief:v1",
  taste: "drift:taste:v1",
  saved: "drift:saved:v1",
  provider: "drift:provider:v1",
  onboarded: "drift:onboarded:v1",
} as const;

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
  travelStyles: [],
  includeActivities: true,
};

export const DEMO_TRIP_BRIEF: TripBrief = {
  ...DEFAULT_TRIP_BRIEF,
  travelStyles: ["city-culture", "food-coffee"],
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

export function loadTripBrief(): TripBrief {
  const raw = readStoredJson(STORAGE_KEYS.brief);
  const parsed = TripBriefSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_TRIP_BRIEF;
}

export function saveTripBrief(brief: TripBrief): boolean {
  const parsed = TripBriefSchema.safeParse(brief);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.brief, parsed.data);
}

export function loadTasteProfile(): LearnedTasteProfile {
  const raw = readStoredJson(STORAGE_KEYS.taste);
  const parsed = LearnedTasteProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : createInitialTasteProfile();
}

export function saveTasteProfile(profile: LearnedTasteProfile): boolean {
  const parsed = LearnedTasteProfileSchema.safeParse(profile);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.taste, parsed.data);
}

export function loadSavedTrips(): ItineraryCard[] {
  const raw = readStoredJson(STORAGE_KEYS.saved);
  const parsed = SavedTripsArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export function saveSavedTrips(trips: ItineraryCard[]): boolean {
  const parsed = SavedTripsArraySchema.safeParse(trips);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.saved, parsed.data);
}

export function loadPreferredProvider(): AIProviderChoice {
  const raw = readStoredJson(STORAGE_KEYS.provider);
  const parsed = AIProviderChoiceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "auto";
}

export function savePreferredProvider(provider: AIProviderChoice): boolean {
  const parsed = AIProviderChoiceSchema.safeParse(provider);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.provider, parsed.data);
}

export function loadOnboarded(): boolean {
  const raw = readStoredJson(STORAGE_KEYS.onboarded);
  const parsed = BooleanFlagSchema.safeParse(raw);
  return parsed.success ? parsed.data : false;
}

export function saveOnboarded(onboarded: boolean): boolean {
  const parsed = BooleanFlagSchema.safeParse(onboarded);
  if (!parsed.success) {
    return false;
  }
  return writeStoredJson(STORAGE_KEYS.onboarded, parsed.data);
}

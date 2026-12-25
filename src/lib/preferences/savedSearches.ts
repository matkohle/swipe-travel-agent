import { z } from "zod";
import { LayoverRequestSchema, LayoverResponseSchema, type LayoverResponse } from "@/lib/layover/types";
import {
  getScopedStorageKey,
  readStoredJson,
  removeStoredKey,
  writeStoredJson,
  type UserStorageSlot,
} from "@/lib/preferences/storage";
import { isoDateFromToday } from "@/lib/preferences/tripDates";
import {
  ItineraryCardSchema,
  ItineraryDiagnosticsSchema,
  LearnedTasteProfileSchema,
  TripBriefSchema,
  TripKindSchema,
  type AIProviderChoice,
  type ItineraryCard,
  type TripBrief,
  type UserApiKeys,
} from "@/types/travel";

/*
 * What a search found stays in this browser, per account, so that coming back shows it
 * instead of searching again. Every entry carries the inputs it belongs to and its time.
 */

/**
 * False if the browser has no room or refuses. The older entry goes in that case, as it
 * would come back as the answer to a search it does not belong to.
 */
function keep(slot: UserStorageSlot, value: unknown, email?: string | null): boolean {
  const key = getScopedStorageKey(slot, email);
  if (writeStoredJson(key, value)) return true;
  removeStoredKey(key);
  return writeStoredJson(key, value);
}

/** Leaves out what cannot be read, e.g. after an update of Drift, and trips that have begun. */
const readCards = (items: unknown[], today: string): ItineraryCard[] =>
  items.flatMap((item) => {
    const card = ItineraryCardSchema.safeParse(item);
    return card.success && card.data.resolvedStartDate >= today ? [card.data] : [];
  });

/* ---------- The swipe search ---------- */

const SearchInfoSchema = z.object({
  brief: TripBriefSchema,
  /** Everything that decides what a search finds, see `searchInputsKey`. */
  inputs: z.string(),
  /** When the first of these trips were found. Null if nothing was found yet. */
  searchedAt: z.string().nullable(),
  /** A search was started and never came to an end. */
  isInterrupted: z.boolean(),
  batchIndex: z.number().int().min(0),
  /** Trips whose reveal was played. */
  revealed: z.array(z.string()),
  notice: z.string().nullable(),
  diagnostics: ItineraryDiagnosticsSchema.nullable(),
});
export type SearchInfo = z.infer<typeof SearchInfoSchema>;
export type SavedSearch = SearchInfo & { deck: ItineraryCard[] };

const StoredSearchSchema = SearchInfoSchema.extend({ deck: z.array(z.unknown()) });

/** Two searches with the same key ask for the same thing. Holds no key of a person. */
export function searchInputsKey(params: {
  brief: TripBrief;
  skippedCountries: string[];
  provider: AIProviderChoice;
  apiKeys: UserApiKeys;
  isBuiltIn: boolean;
}): string {
  const { brief, skippedCountries, provider, apiKeys, isBuiltIn } = params;
  const isExact = brief.timeframeMode === "exact";
  const names = (["geminiApiKey", "deepseekApiKey", "serpApiKey", "searchApiKey", "apifyApiToken"] as const)
    .filter((name) => apiKeys[name]);
  return JSON.stringify([
    brief.originIata,
    brief.totalBudget ?? null,
    brief.currency,
    isExact ? [brief.startDate, brief.endDate] : [brief.flexibleDays, brief.flexibleWindow],
    brief.travelers,
    brief.preferredRegion,
    [...brief.tripKinds].sort(),
    brief.includeActivities,
    [...skippedCountries].sort(),
    // Without other services neither the AI nor the keys matter.
    ...(isBuiltIn ? ["built-in"] : [provider, names]),
  ]);
}

export const saveSearch = (search: SavedSearch, email?: string | null): boolean =>
  keep("search", search, email);

export function loadSearch(
  email?: string | null,
  today = isoDateFromToday()
): SavedSearch | null {
  const stored = StoredSearchSchema.safeParse(readStoredJson(getScopedStorageKey("search", email)));
  if (!stored.success) return null;
  const deck = readCards(stored.data.deck, today);
  // Nothing of it is left, which is not the same as having swiped through everything.
  if (deck.length === 0 && stored.data.deck.length > 0) return null;
  return { ...stored.data, deck };
}

/* ---------- The layover search ---------- */

const SavedLayoverSchema = z.object({
  request: LayoverRequestSchema,
  result: LayoverResponseSchema.nullable(),
  /** False while a search runs, so also if it was cut off. */
  isDone: z.boolean(),
});
export type SavedLayover = z.infer<typeof SavedLayoverSchema>;

const leavesFrom = (flights: Array<{ departure: string }>) => flights[0].departure.slice(0, 10);

/** Without the stops whose first flight has left. Null if there is nothing left to compare. */
function withoutDeparted(result: LayoverResponse, today: string): LayoverResponse | null {
  if (leavesFrom(result.baseline.flights) < today) return null;
  return {
    ...result,
    options: result.options.flatMap((option) => {
      const choices = option.choices.filter(({ tickets }) => leavesFrom(tickets[0].flights) >= today);
      return choices.length > 0 ? [{ ...option, choices }] : [];
    }),
  };
}

export const saveLayover = (layover: SavedLayover, email?: string | null): boolean =>
  keep("layover", layover, email);

export function loadLayover(
  email?: string | null,
  today = isoDateFromToday()
): SavedLayover | null {
  const stored = SavedLayoverSchema.safeParse(readStoredJson(getScopedStorageKey("layover", email)));
  if (!stored.success) return null;
  const { result } = stored.data;
  return { ...stored.data, result: result && withoutDeparted(result, today) };
}

/* ---------- Checked prices of single trips ---------- */

const MAX_CHECKED_TRIPS = 12;
const CheckedTripsSchema = z.array(z.object({ key: z.string(), card: z.unknown() }));

/** The same trip on other dates, for more people or another budget is another question. */
const checkedTripKey = (card: ItineraryCard): string =>
  [
    card.id,
    card.resolvedStartDate,
    card.resolvedEndDate,
    card.travelers,
    card.currency,
    card.budgetDelta === undefined ? "" : Math.round(card.estimatedTotal + card.budgetDelta),
  ].join("|");

const loadCheckedTrips = (email?: string | null) => {
  const stored = CheckedTripsSchema.safeParse(readStoredJson(getScopedStorageKey("prices", email)));
  return stored.success ? stored.data : [];
};

/** The trip with the prices looked up for it earlier. */
export function findCheckedTrip(
  card: ItineraryCard,
  email?: string | null,
  today = isoDateFromToday()
): ItineraryCard | null {
  const key = checkedTripKey(card);
  const hit = loadCheckedTrips(email).find((trip) => trip.key === key);
  return hit ? (readCards([hit.card], today)[0] ?? null) : null;
}

export function saveCheckedTrip(
  asked: ItineraryCard,
  checked: ItineraryCard,
  email?: string | null
): boolean {
  const key = checkedTripKey(asked);
  const others = loadCheckedTrips(email).filter((trip) => trip.key !== key);
  return keep("prices", [{ key, card: checked }, ...others].slice(0, MAX_CHECKED_TRIPS), email);
}

/* ---------- Where the person was ---------- */

const ViewSchema = z.object({
  tab: z.enum(["discover", "search", "saved", "profile"]),
  searchMode: z.enum(["discover", "stopover"]),
});
export type SavedView = z.infer<typeof ViewSchema>;
export type SearchMode = SavedView["searchMode"];

export const saveView = (view: SavedView, email?: string | null): boolean =>
  keep("view", view, email);

export function loadView(email?: string | null): SavedView {
  const stored = ViewSchema.safeParse(readStoredJson(getScopedStorageKey("view", email)));
  return stored.success ? stored.data : { tab: "discover", searchMode: "discover" };
}

const FeedSchema = z.object({
  filter: z.union([
    z.enum(["for-you", "weekend", "under-budget", "hidden-gems"]),
    TripKindSchema,
  ]),
  seed: z.number().int().min(0),
  limit: z.number().int().min(1),
  hidden: z.array(z.string()),
  /** The taste the order was made with. Later swipes count from the next shuffle on. */
  taste: LearnedTasteProfileSchema,
});
export type SavedFeed = z.infer<typeof FeedSchema>;

export const saveFeed = (feed: SavedFeed, email?: string | null): boolean =>
  keep("feed", feed, email);

export function loadFeed(email?: string | null): SavedFeed | null {
  const stored = FeedSchema.safeParse(readStoredJson(getScopedStorageKey("feed", email)));
  return stored.success ? stored.data : null;
}

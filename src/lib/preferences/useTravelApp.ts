"use client";

import { buildByokHeaders } from "@/lib/api/byokHeaders";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AIProviderChoiceSchema,
  AuthSessionResponseSchema,
  GenerateItinerariesResponseSchema,
  GoogleUserSessionSchema,
  KeyTestRequestSchema,
  KeyTestResponseSchema,
  ProviderStatusSchema,
  TripBriefSchema,
  type AIProviderChoice,
  type DislikeReason,
  type GenerateItinerariesRequest,
  type GoogleUserSession,
  type GroundingMode,
  type ItineraryCard,
  type ItineraryDiagnostics,
  type KeyTestProvider,
  type KeyTestResponse,
  type LearnedTasteProfile,
  type ProviderStatus,
  type TripBrief,
  type UserApiKeys,
} from "@/types/travel";
import {
  generateDiscoverFeed,
  generateOfflineBatch,
  type DiscoverFilter,
} from "@/lib/demo/offlineData";
import {
  applyDislikeReason,
  computeTasteInsights,
  forgetPasses,
  recordSwipe,
  resetLearnedTaste,
  type TasteInsights,
} from "@/lib/preferences/engine";
import {
  countriesToSkip,
  leaveOutCountries,
} from "@/lib/preferences/beenThere";
import {
  DEFAULT_TRIP_BRIEF,
  NOT_BEEN_ANYWHERE,
  loadBeenThere,
  saveBeenThere,
  type BeenThere,
  clearApiKeys as clearStoredApiKeys,
  createInitialTasteProfile,
  hasStoredTripBrief,
  deleteUserData,
  loadApiKeys,
  loadKeySetupDone,
  loadCustomGoogleClientId,
  loadOnboarded,
  loadPreferredProvider,
  loadSavedTrips,
  loadTasteProfile,
  loadTripBrief,
  normalizeUserApiKeys,
  saveApiKeys as saveStoredApiKeys,
  saveKeySetupDone,
  saveCustomGoogleClientId,
  saveOnboarded,
  savePreferredProvider,
  saveSavedTrips,
  saveTasteProfile,
  saveTripBrief,
} from "@/lib/preferences/storage";
import type { LayoverRequest } from "@/lib/layover/types";
import {
  deleteAccountKeys,
  fetchAccountKeys,
  loadSyncMark,
  planSync,
  saveSyncMark,
  storeAccountKeys,
} from "@/lib/vault/keySync";
import { guessStartAirport } from "@/lib/preferences/startAirport";
import { canSearchLive } from "@/lib/preferences/liveAccess";
import {
  loadFeed,
  loadSearch,
  loadView,
  saveFeed,
  saveLayover,
  saveSearch,
  saveView,
  searchInputsKey,
  type SavedLayover,
  type SearchInfo,
  type SearchMode,
} from "@/lib/preferences/savedSearches";
import {
  findVisitorData,
  hasAccountTrips,
  moveVisitorDataToAccount,
} from "@/lib/preferences/visitorData";
import { suggestBrief, takeStart } from "@/lib/together/device";

export type AppTab = "discover" | "search" | "saved" | "profile";
export type ProfileSection = "taste" | "been-there" | "keys" | "settings";

export interface PassPromptState {
  card: ItineraryCard;
  expiresAt: number;
}

/** What the last swipe changed, so that it can be taken back. */
interface LastSwipe {
  card: ItineraryCard;
  tasteBefore: LearnedTasteProfile;
  isNewlySaved: boolean;
}

const LIVE_ENGINE_LOADING_STAGES = [
  "Looking up live fares",
  "Looking up places to stay",
  "Comparing trips",
] as const;

const AI_LOADING_STAGES = [
  "Asking for trip ideas",
  "Estimating prices",
  "Comparing trips",
] as const;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    "Google sign-in is not set up on this server. You can add a Google Web Client ID below.",
  session_secret_missing:
    "Sign-in is not available on this server right now. Everything else works without it.",
  oauth_denied: "Google sign-in was cancelled before completion.",
  oauth_invalid_state:
    "Google sign-in state verification expired. Please try signing in again.",
  oauth_token_exchange_failed:
    "Google token exchange failed. Check that your Authorized Redirect URI matches the callback URL.",
  oauth_missing_access_token:
    "Google did not return an access token. Please try again.",
  oauth_userinfo_failed:
    "Could not verify your Google profile details. Please try again.",
  oauth_email_not_verified:
    "Your Google account email must be verified to sign in to Drift.",
  oauth_callback_error:
    "Unexpected error while completing Google sign-in. Please try again.",
};
const UNKNOWN_AUTH_ERROR = "Google sign-in did not work. Please try again.";

const SESSION_ENDED_NOTICE =
  "Your sign-in has ended, so these are built-in trips with estimated prices. Sign in again to see live prices.";

/** Drift opens for a visitor when the session check takes longer than this. */
const SESSION_CHECK_TIMEOUT_MS = 8000;

/** How often the account is asked for keys when somebody comes back to Drift. */
const KEY_PULL_PAUSE_MS = 60_000;

const PASS_PROMPT_DURATION_MS = 15_000;
const PREFETCH_THRESHOLD = 2;
const BATCH_SIZE = 4;
const FEED_PAGE = 8;

function formatDestinationKey(card: ItineraryCard): string {
  return `${card.destinationCity} (${card.destinationIata})`;
}

function mergeUniqueDestinations(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function filterOutExistingCards(
  incoming: ItineraryCard[],
  existingDeck: ItineraryCard[],
  savedTrips: ItineraryCard[]
): ItineraryCard[] {
  const seenIds = new Set<string>();
  const seenIatas = new Set<string>();
  const seenCities = new Set<string>();

  for (const card of [...existingDeck, ...savedTrips]) {
    seenIds.add(card.id);
    seenIatas.add(card.destinationIata.toUpperCase());
    seenCities.add(card.destinationCity.trim().toLowerCase());
  }

  return incoming.filter((card) => {
    const iata = card.destinationIata.toUpperCase();
    const city = card.destinationCity.trim().toLowerCase();
    if (seenIds.has(card.id) || seenIatas.has(iata) || seenCities.has(city)) {
      return false;
    }
    seenIds.add(card.id);
    seenIatas.add(iata);
    seenCities.add(city);
    return true;
  });
}

/** Changes whenever a search would have to leave out other countries. */
const skipKey = (beenThere: BeenThere) =>
  [...countriesToSkip(beenThere)].sort().join();

function syncOfflineQueryParam(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (enabled) {
      url.searchParams.set("demo", "offline");
    } else {
      url.searchParams.delete("demo");
    }
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  } catch {
    // Ignore history API errors in restricted iframe environments
  }
}

function clearAuthErrorQueryParam(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("authError")) return;
    url.searchParams.delete("authError");
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  } catch {
    // Ignore history API errors
  }
}

/** The code can come from the URL, so an unknown one is never shown as text. */
function mapAuthErrorMessage(code: string): string {
  return Object.hasOwn(AUTH_ERROR_MESSAGES, code)
    ? AUTH_ERROR_MESSAGES[code]
    : UNKNOWN_AUTH_ERROR;
}

/**
 * Primary state for Drift. Everything works for a visitor, whose data is stored
 * without an email. Signing in switches to that account's own data.
 */
export function useTravelApp() {
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("discover");
  const [searchMode, setSearchMode] = useState<SearchMode>("discover");
  const [profileSection, setProfileSection] = useState<ProfileSection>("taste");
  const [discoverFilter, setDiscoverFilterState] = useState<DiscoverFilter>("for-you");
  const [discoverSeed, setDiscoverSeed] = useState(0);
  const [discoverLimit, setDiscoverLimit] = useState(FEED_PAGE);
  const [hiddenFeedPlaces, setHiddenFeedPlaces] = useState<string[]>([]);
  /**
   * The feed keeps its order while someone scrolls or comes back: taste learned from it
   * counts from the next shuffle, filter or search on.
   */
  const [feedTaste, setFeedTaste] = useState(createInitialTasteProfile);
  const [isKeySetupPending, setIsKeySetupPending] = useState(false);

  // Google Auth session state
  const [user, setUser] = useState<GoogleUserSession | null>(null);
  const [googleOAuthServerReady, setGoogleOAuthServerReady] = useState(false);
  const [serverGoogleClientId, setServerGoogleClientId] = useState<
    string | null
  >(null);
  const [callbackUrl, setCallbackUrl] = useState(
    "/api/auth/callback/google"
  );
  const [customGoogleClientId, setCustomGoogleClientIdState] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSessionEnded, setIsSessionEnded] = useState(false);
  /** Signed in only: what a visitor saved in this browser before. */
  const [visitorData, setVisitorData] =
    useState<ReturnType<typeof findVisitorData>>(null);
  /** Visitor only: an account has trips in this browser that are not shown now. */
  const [hasHiddenAccountTrips, setHasHiddenAccountTrips] = useState(false);

  // Scoped user workspace state
  const [brief, setBrief] = useState<TripBrief>(DEFAULT_TRIP_BRIEF);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [tasteProfile, setTasteProfile] = useState<LearnedTasteProfile>(() =>
    createInitialTasteProfile()
  );
  const [savedTrips, setSavedTrips] = useState<ItineraryCard[]>([]);
  const [beenThere, setBeenThere] = useState<BeenThere>(NOT_BEEN_ANYWHERE);
  const [deck, setDeck] = useState<ItineraryCard[]>([]);
  /** What the deck was searched with, and when. Null before the first search. */
  const [searchInfo, setSearchInfo] = useState<SearchInfo | null>(null);
  const [isSearchStored, setIsSearchStored] = useState(true);
  const [selectedProvider, setSelectedProviderState] =
    useState<AIProviderChoice>("auto");
  const [apiKeys, setApiKeysState] = useState<UserApiKeys>({});
  const [isKeySyncAvailable, setIsKeySyncAvailable] = useState<boolean | null>(null);
  const [isKeySyncOn, setIsKeySyncOn] = useState(false);
  const [keySyncStatus, setKeySyncStatus] = useState<
    "idle" | "working" | "failed" | "later" | "changed"
  >("idle");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(
    null
  );
  const [offlineDemo, setOfflineDemoState] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<ItineraryDiagnostics | null>(
    null
  );
  const [lastProviderUsed, setLastProviderUsed] = useState<
    "gemini" | "deepseek" | "demo" | null
  >(null);
  const [lastGroundingMode, setLastGroundingMode] =
    useState<GroundingMode | null>(null);
  const [lastPassPrompt, setLastPassPrompt] = useState<PassPromptState | null>(
    null
  );

  const [lastSwipe, setLastSwipe] = useState<LastSwipe | null>(null);
  /** The search with the dates of a shared round, until the person decides on it. */
  const [suggestedBrief, setSuggestedBrief] = useState<TripBrief | null>(null);

  // Refs prevent stale closures across rapid swipes, auth transitions, and background prefetches
  const userRef = useRef<GoogleUserSession | null>(null);
  const customGoogleClientIdRef = useRef("");
  const briefRef = useRef<TripBrief>(DEFAULT_TRIP_BRIEF);
  /** For people who have not chosen anything yet: leaves from the airport near them. */
  const firstBriefRef = useRef<TripBrief>(DEFAULT_TRIP_BRIEF);
  const hasCompletedOnboardingRef = useRef(false);
  const tasteProfileRef = useRef<LearnedTasteProfile>(tasteProfile);
  const savedTripsRef = useRef<ItineraryCard[]>([]);
  const deckRef = useRef<ItineraryCard[]>([]);
  const beenThereRef = useRef<BeenThere>(NOT_BEEN_ANYWHERE);
  const searchInfoRef = useRef<SearchInfo | null>(null);
  /** Only a search the person started may load more trips while they swipe. */
  const isSearchActiveRef = useRef(false);
  const selectedProviderRef = useRef<AIProviderChoice>("auto");
  const apiKeysRef = useRef<UserApiKeys>({});
  const offlineDemoRef = useRef(false);
  /** One change of the stored keys after the other. */
  const keySyncQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const lastKeyPullRef = useRef(0);
  const providerStatusRef = useRef<ProviderStatus | null>(null);
  const isSessionEndedRef = useRef(false);

  const isLoadingRef = useRef(false);
  const prefetchInFlightRef = useRef(false);
  const batchIndexRef = useRef(0);
  const requestEpochRef = useRef(0);
  const authEpochRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const passPromptTimerRef = useRef<number | null>(null);
  const lastSwipeRef = useRef<LastSwipe | null>(null);
  const lastPassPromptRef = useRef<PassPromptState | null>(null);

  const clearPassPromptTimer = useCallback(() => {
    if (passPromptTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(passPromptTimerRef.current);
      passPromptTimerRef.current = null;
    }
  }, []);

  const dismissPassPrompt = useCallback(() => {
    clearPassPromptTimer();
    lastPassPromptRef.current = null;
    setLastPassPrompt(null);
  }, [clearPassPromptTimer]);

  const rememberSwipe = useCallback((swipe: LastSwipe | null) => {
    lastSwipeRef.current = swipe;
    setLastSwipe(swipe);
  }, []);

  /** What a search started now would ask for. */
  const currentInputs = useCallback(
    () =>
      searchInputsKey({
        brief: briefRef.current,
        skippedCountries: countriesToSkip(beenThereRef.current),
        provider: selectedProviderRef.current,
        apiKeys: apiKeysRef.current,
        isBuiltIn: offlineDemoRef.current || isSessionEndedRef.current,
      }),
    []
  );

  /** Stores the deck on hand together with what is known about its search. */
  const keepSearch = useCallback((change: Partial<SearchInfo> = {}) => {
    const next: SearchInfo = {
      brief: briefRef.current,
      inputs: "",
      searchedAt: null,
      isInterrupted: false,
      batchIndex: batchIndexRef.current,
      revealed: [],
      notice: null,
      diagnostics: null,
      ...searchInfoRef.current,
      ...change,
    };
    searchInfoRef.current = next;
    setSearchInfo(next);
    setIsSearchStored(
      saveSearch({ ...next, deck: deckRef.current }, userRef.current?.email)
    );
  }, []);

  const executeFetch = useCallback(
    async (options: {
      targetBrief: TripBrief;
      targetTaste: LearnedTasteProfile;
      targetSaved: ItineraryCard[];
      targetDeck: ItineraryCard[];
      targetProvider: AIProviderChoice;
      targetApiKeys: UserApiKeys;
      useOfflineDemo: boolean;
      mode: "replace" | "append";
    }) => {
      const {
        targetBrief,
        targetTaste,
        targetSaved,
        targetDeck,
        targetProvider,
        targetApiKeys,
        useOfflineDemo,
        mode,
      } = options;

      const useBuiltInTrips =
        useOfflineDemo ||
        isSessionEndedRef.current ||
        !canSearchLive(userRef.current !== null);

      if (mode === "append") {
        if (prefetchInFlightRef.current || isLoadingRef.current) {
          return;
        }
        prefetchInFlightRef.current = true;
        setIsPrefetching(true);
      } else {
        requestEpochRef.current += 1;
        abortControllerRef.current?.abort();
        abortControllerRef.current = new AbortController();
        prefetchInFlightRef.current = false;
        isLoadingRef.current = true;
        setIsPrefetching(false);
        setIsLoading(true);
        setLoadingStageIndex(0);
        setError(null);
        rememberSwipe(null);
        isSearchActiveRef.current = true;
        // Until there is an answer, the trips on hand still belong to the earlier inputs.
        if (deckRef.current.length === 0) searchInfoRef.current = null;
        keepSearch({
          isInterrupted: true,
          ...(deckRef.current.length === 0
            ? { brief: targetBrief, inputs: currentInputs() }
            : {}),
        });
      }
      const inputs = currentInputs();

      const epoch = requestEpochRef.current;
      const signal =
        mode === "replace" ? abortControllerRef.current?.signal : undefined;

      const excludeDestinations = mergeUniqueDestinations([
        ...targetTaste.excludedDestinations,
        ...targetDeck.map(formatDestinationKey),
        ...targetSaved.map(formatDestinationKey),
      ]);

      const payload: GenerateItinerariesRequest = {
        brief: targetBrief,
        tasteProfile: targetTaste,
        excludeDestinations,
        excludeCountries: countriesToSkip(beenThereRef.current),
        count: BATCH_SIZE,
        preferredProvider: targetProvider,
        batchIndex: batchIndexRef.current,
      };

      try {
        let parsedResponse;
        const response = useBuiltInTrips
          ? null
          : await fetch("/api/itineraries", {
              method: "POST",
              headers: buildByokHeaders(targetApiKeys),
              body: JSON.stringify(payload),
              signal,
            });

        if (!response) {
          parsedResponse = generateOfflineBatch(
            payload,
            isSessionEndedRef.current ? SESSION_ENDED_NOTICE : undefined
          );
        } else if (response.status === 401) {
          // The session ran out while Drift was open. Carry on without asking again.
          if (epoch !== requestEpochRef.current) return;
          isSessionEndedRef.current = true;
          setIsSessionEnded(true);
          parsedResponse = generateOfflineBatch(payload, SESSION_ENDED_NOTICE);
        } else {
          if (!response.ok) {
            let errorMessage = `Unable to curate itineraries (${response.status}).`;
            try {
              const errorBody = (await response.json()) as {
                error?: string;
                message?: string;
              };
              if (errorBody?.error || errorBody?.message) {
                errorMessage =
                  errorBody.error ?? errorBody.message ?? errorMessage;
              }
            } catch {
              // Ignore non-JSON error body
            }
            throw new Error(errorMessage);
          }

          const rawJson: unknown = await response.json();
          const validated = GenerateItinerariesResponseSchema.safeParse(rawJson);
          if (!validated.success) {
            throw new Error("Received an unexpected itinerary payload.");
          }
          parsedResponse = validated.data;
        }

        if (epoch !== requestEpochRef.current) {
          return;
        }

        const currentDeck = mode === "append" ? deckRef.current : [];
        const uniqueCards = filterOutExistingCards(
          parsedResponse.itineraries,
          currentDeck,
          savedTripsRef.current
        );

        const nextDeck =
          mode === "append" ? [...currentDeck, ...uniqueCards] : uniqueCards;

        deckRef.current = nextDeck;
        setDeck(nextDeck);
        setLastProviderUsed(parsedResponse.providerUsed);
        setLastGroundingMode(parsedResponse.groundingMode);
        setDiagnostics(parsedResponse.diagnostics ?? null);
        // Later batches say what they miss on each card, except when sign-in has ended.
        if (mode === "replace" || isSessionEndedRef.current) {
          setNotice(parsedResponse.notice ?? null);
        }
        batchIndexRef.current += 1;
        keepSearch({
          batchIndex: batchIndexRef.current,
          diagnostics: parsedResponse.diagnostics ?? null,
          ...(mode === "replace"
            ? {
                brief: targetBrief,
                inputs,
                searchedAt: new Date().toISOString(),
                isInterrupted: false,
                revealed: [],
              }
            : {}),
          ...(mode === "replace" || isSessionEndedRef.current
            ? { notice: parsedResponse.notice ?? null }
            : {}),
          // Without a session the search goes on with the built-in trips.
          ...(isSessionEndedRef.current ? { inputs: currentInputs() } : {}),
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (epoch !== requestEpochRef.current) {
          return;
        }
        if (mode === "replace") {
          // Browsers word a lost connection in their own way, e.g. "Load failed".
          const message =
            err instanceof Error && !(err instanceof TypeError)
              ? err.message
              : "Could not reach Drift. Check your connection or use the built-in trips.";
          setError(message);
        }
      } finally {
        if (mode === "replace" && epoch === requestEpochRef.current) {
          isLoadingRef.current = false;
          setIsLoading(false);
        }
        if (mode === "append") {
          prefetchInFlightRef.current = false;
          setIsPrefetching(false);
        }
      }
    },
    [currentInputs, keepSearch, rememberSwipe]
  );

  const searchAgain = useCallback(
    () =>
      executeFetch({
        targetBrief: briefRef.current,
        targetTaste: tasteProfileRef.current,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: selectedProviderRef.current,
        targetApiKeys: apiKeysRef.current,
        useOfflineDemo: offlineDemoRef.current,
        mode: "replace",
      }),
    [executeFetch]
  );

  /** Reads what is stored for this account, or for the visitor if there is no email. */
  const loadStoredPreferences = useCallback((email: string | null) => {
    if (offlineDemoRef.current) {
      if (!hasStoredTripBrief(email)) saveTripBrief(firstBriefRef.current, email);
      if (!loadOnboarded(email)) saveOnboarded(true, email);
    }

    briefRef.current = hasStoredTripBrief(email) ? loadTripBrief(email) : firstBriefRef.current;
    // Unreadable settings start over, instead of a search nobody chose.
    hasCompletedOnboardingRef.current =
      loadOnboarded(email) && hasStoredTripBrief(email);
    tasteProfileRef.current = loadTasteProfile(email);
    savedTripsRef.current = loadSavedTrips(email);
    beenThereRef.current = loadBeenThere(email);
    selectedProviderRef.current = loadPreferredProvider(email);
    // Keys only work with a session, so a visitor has none.
    apiKeysRef.current = email ? loadApiKeys(email) : {};

    setBrief(briefRef.current);
    setHasCompletedOnboarding(hasCompletedOnboardingRef.current);
    setTasteProfile(tasteProfileRef.current);
    setSavedTrips(savedTripsRef.current);
    setBeenThere(beenThereRef.current);
    setSelectedProviderState(selectedProviderRef.current);
    setApiKeysState(apiKeysRef.current);
    // Only on a first start, never for someone who already uses Drift here.
    setIsKeySetupPending(
      email !== null && !hasCompletedOnboardingRef.current && !loadKeySetupDone(email)
    );
    const feed = loadFeed(email);
    setDiscoverFilterState(feed?.filter ?? "for-you");
    setDiscoverSeed(feed?.seed ?? 0);
    setDiscoverLimit(feed?.limit ?? FEED_PAGE);
    setHiddenFeedPlaces(feed?.hidden ?? []);
    setFeedTaste(feed?.taste ?? tasteProfileRef.current);
    setVisitorData(email ? findVisitorData(email) : null);
    setHasHiddenAccountTrips(!email && hasAccountTrips());
  }, []);

  /** Brings back the last search. A new one only starts when the person asks for it. */
  const showLastSearch = useCallback((email: string | null) => {
    const last = loadSearch(email);
    isSearchActiveRef.current = false;
    deckRef.current = last?.deck ?? [];
    batchIndexRef.current = last?.batchIndex ?? 0;
    // The trip on top was seen already, so it does not open by itself.
    searchInfoRef.current = last && {
      ...last,
      revealed: [...last.revealed, ...last.deck.slice(0, 1).map(({ id }) => id)],
    };
    setDeck(deckRef.current);
    setSearchInfo(searchInfoRef.current);
    setIsSearchStored(true);
    setNotice(last?.notice ?? null);
    setDiagnostics(last?.diagnostics ?? null);
  }, []);

  /** Switches to one person's data. Nothing of the previous person stays in memory. */
  const openWorkspace = useCallback(
    (email: string | null) => {
      requestEpochRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      prefetchInFlightRef.current = false;
      isLoadingRef.current = false;

      dismissPassPrompt();
      setIsLoading(false);
      setIsPrefetching(false);
      rememberSwipe(null);
      setError(null);
      setLastProviderUsed(null);
      setLastGroundingMode(null);

      loadStoredPreferences(email);
      showLastSearch(email);
      const view = loadView(email);
      setActiveTab(view.tab);
      setSearchMode(view.searchMode);
    },
    [dismissPassPrompt, loadStoredPreferences, rememberSwipe, showLastSearch]
  );

  /** Puts keys that came from the account into this browser. */
  const takeKeys = useCallback((keys: UserApiKeys, email: string) => {
    const next = normalizeUserApiKeys(keys);
    saveStoredApiKeys(next, email);
    if (next.geminiApiKey || next.deepseekApiKey) saveKeySetupDone(email);
    if (userRef.current?.email !== email) return;
    if (JSON.stringify(next) !== JSON.stringify(apiKeysRef.current)) {
      apiKeysRef.current = next;
      setApiKeysState(next);
    }
    if (next.geminiApiKey || next.deepseekApiKey) setIsKeySetupPending(false);
  }, []);

  /** Brings the changed keys of this device into the account. */
  const pushKeys = useCallback(
    async (email: string, base: string | null): Promise<void> => {
      const keys = loadApiKeys(email);
      const answer = await storeAccountKeys(keys, base);
      const isHere = userRef.current?.email === email;
      if (answer?.account.state === "saved") {
        saveSyncMark({ version: answer.account.version, isDirty: false }, email);
        if (answer.isRefused) takeKeys(answer.account.keys, email);
        if (!isHere) return;
        setIsKeySyncOn(true);
        setKeySyncStatus(answer.isRefused ? "changed" : "idle");
      } else if (answer?.isRefused) {
        // Deleted on another device in the meantime.
        const plan = planSync(answer.account, keys, loadSyncMark(email));
        saveSyncMark(plan.mark, email);
        takeKeys(plan.keys, email);
        if (!isHere) return;
        setIsKeySyncOn(false);
        setKeySyncStatus("changed");
      } else if (isHere) {
        setKeySyncStatus(base === null ? "failed" : "later");
      }
    },
    [takeKeys]
  );

  const inKeyQueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = keySyncQueueRef.current.then(task);
    keySyncQueueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  /** Asks the account for keys, e.g. those that were added on another device. */
  const pullKeys = useCallback(
    (email: string): Promise<void> =>
      inKeyQueue(async () => {
        lastKeyPullRef.current = Date.now();
        const account = await fetchAccountKeys();
        // Signed out or deleted while waiting: nothing may be written any more.
        if (!account || userRef.current?.email !== email) return;
        const plan = planSync(account, loadApiKeys(email), loadSyncMark(email));
        saveSyncMark(plan.mark, email);
        takeKeys(plan.keys, email);
        setIsKeySyncAvailable(account.state !== "unavailable");
        setIsKeySyncOn(plan.mark !== null && account.state !== "unavailable");
        setKeySyncStatus("idle");
        if (plan.shouldUpload && plan.mark) await pushKeys(email, plan.mark.version);
      }),
    [inKeyQueue, pushKeys, takeKeys]
  );

  /** Before the first screen, only if this device has no key and would ask for one. */
  const pullMissingKeys = useCallback(
    async (email: string) => {
      setIsKeySyncAvailable(null);
      setIsKeySyncOn(loadSyncMark(email) !== null);
      setKeySyncStatus("idle");
      const { geminiApiKey, deepseekApiKey } = loadApiKeys(email);
      const pull = pullKeys(email);
      if (!geminiApiKey && !deepseekApiKey) await pull;
    },
    [pullKeys]
  );

  useEffect(() => {
    const onReturn = () => {
      const email = userRef.current?.email;
      const isDue = Date.now() - lastKeyPullRef.current > KEY_PULL_PAUSE_MS;
      if (document.visibilityState === "visible" && email && isDue) void pullKeys(email);
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [pullKeys]);

  // Cycle loading stage copy every 1.6s while loading
  useEffect(() => {
    if (!isLoading) return;
    const intervalId = window.setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % 3);
    }, 1600);
    return () => window.clearInterval(intervalId);
  }, [isLoading]);

  // On mount: find out who is here, then open their data. Without a session that is the visitor.
  useEffect(() => {
    let cancelled = false;

    async function loadProviderStatus() {
      try {
        const response = await fetch("/api/providers", { cache: "no-store" });
        if (!response.ok) return;
        const parsed = ProviderStatusSchema.safeParse(await response.json());
        if (!parsed.success || cancelled) return;
        providerStatusRef.current = parsed.data;
        setProviderStatus(parsed.data);
      } catch {
        // Not needed for the built-in trips or for a person's own keys
      }
    }

    async function loadSession() {
      try {
        const response = await fetch("/api/auth/session", {
          cache: "no-store",
          signal: AbortSignal.timeout(SESSION_CHECK_TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const parsed = AuthSessionResponseSchema.safeParse(await response.json());
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    }

    async function hydrateOnMount() {
      await Promise.resolve();
      if (cancelled) return;

      const params = new URLSearchParams(window.location.search);
      const rawAuthError = params.get("authError");
      clearAuthErrorQueryParam();

      const storedClientId = loadCustomGoogleClientId();
      customGoogleClientIdRef.current = storedClientId;
      setCustomGoogleClientIdState(storedClientId);

      offlineDemoRef.current = params.get("demo") === "offline";
      setOfflineDemoState(offlineDemoRef.current);

      const providersLoaded = loadProviderStatus();
      const airportGuessed = guessStartAirport().then(({ city, iata }) => {
        firstBriefRef.current = { ...DEFAULT_TRIP_BRIEF, originCity: city, originIata: iata };
      });
      const session = await loadSession();
      const sessionUser = session?.authenticated ? session.user : null;
      // A signed-in person's first search depends on which keys the server has.
      if (sessionUser) await providersLoaded;
      if (!hasStoredTripBrief(sessionUser?.email)) await airportGuessed;
      if (cancelled) return;

      if (session) {
        setGoogleOAuthServerReady(session.googleOAuthServerReady);
        setServerGoogleClientId(session.googleClientId);
        setCallbackUrl(session.callbackUrl);
      }
      if (rawAuthError || session?.configurationError) {
        setAuthError(
          mapAuthErrorMessage(rawAuthError || session?.configurationError || "")
        );
      }

      userRef.current = sessionUser;
      if (sessionUser) await pullMissingKeys(sessionUser.email);
      if (cancelled) return;
      setUser(sessionUser);
      openWorkspace(sessionUser?.email ?? null);
      const start = takeStart();
      if (start) {
        setSuggestedBrief(
          suggestBrief(briefRef.current, start, hasCompletedOnboardingRef.current)
        );
      }
      setIsHydrated(true);
    }

    void hydrateOnMount();

    return () => {
      cancelled = true;
      clearPassPromptTimer();
      abortControllerRef.current?.abort();
    };
  }, [clearPassPromptTimer, openWorkspace, pullMissingKeys]);

  const setCustomGoogleClientId = useCallback((clientId: string) => {
    const trimmed = clientId.trim();
    customGoogleClientIdRef.current = trimmed;
    setCustomGoogleClientIdState(trimmed);
    saveCustomGoogleClientId(trimmed);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogleCredential = useCallback(
    async (credential: string, clientId?: string): Promise<boolean> => {
      const cleanCredential = credential.trim();
      if (!cleanCredential) {
        setAuthError("Missing Google credential token.");
        return false;
      }

      authEpochRef.current += 1;
      const epoch = authEpochRef.current;
      setAuthError(null);

      const resolvedClientId =
        clientId?.trim() || customGoogleClientIdRef.current || undefined;

      try {
        const response = await fetch("/api/auth/google/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            credential: cleanCredential,
            ...(resolvedClientId ? { clientId: resolvedClientId } : {}),
          }),
        });

        const rawJson: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const errMessage =
            rawJson &&
            typeof rawJson === "object" &&
            "error" in rawJson &&
            typeof (rawJson as { error?: unknown }).error === "string"
              ? (rawJson as { error: string }).error
              : `Google sign-in failed (${response.status}).`;
          if (epoch === authEpochRef.current) {
            setAuthError(errMessage);
          }
          return false;
        }

        const verifiedUser =
          rawJson && typeof rawJson === "object" && "user" in rawJson
            ? GoogleUserSessionSchema.safeParse(
                (rawJson as { user: unknown }).user
              )
            : null;

        if (!verifiedUser?.success) {
          if (epoch === authEpochRef.current) {
            setAuthError("Received an unexpected Google session response.");
          }
          return false;
        }

        if (epoch !== authEpochRef.current) {
          return false;
        }

        const isSamePerson =
          userRef.current?.email.toLowerCase() ===
          verifiedUser.data.email.toLowerCase();
        userRef.current = verifiedUser.data;
        isSessionEndedRef.current = false;
        await pullMissingKeys(verifiedUser.data.email);
        if (epoch !== authEpochRef.current) return false;
        setUser(verifiedUser.data);
        setIsSessionEnded(false);
        setAuthError(null);
        if (!isSamePerson) openWorkspace(verifiedUser.data.email);

        return true;
      } catch (err) {
        if (epoch === authEpochRef.current) {
          setAuthError(
            err instanceof Error
              ? err.message
              : "Network error while verifying Google sign-in."
          );
        }
        return false;
      }
    },
    [openWorkspace, pullMissingKeys]
  );

  /** Returns false, with the person still signed in, if the server did not end the session. */
  const endSession = useCallback(async (): Promise<boolean> => {
    authEpochRef.current += 1;
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) return false;
    } catch {
      return false;
    }
    userRef.current = null;
    isSessionEndedRef.current = false;
    setUser(null);
    setIsSessionEnded(false);
    setAuthError(null);
    return true;
  }, []);

  const showVisitorStart = useCallback(() => {
    setProfileSection("taste");
    openWorkspace(null);
  }, [openWorkspace]);

  /** The account's data stays in this browser, hidden until the same person signs in again. */
  const signOut = useCallback(async (): Promise<boolean> => {
    const isSignedOut = await endSession();
    if (isSignedOut) {
      showVisitorStart();
    } else {
      setAuthError(
        "Could not reach Drift, so you are still signed in. Check your connection and try again."
      );
    }
    return isSignedOut;
  }, [endSession, showVisitorStart]);

  /**
   * Deletes everything stored for this person in this browser and the keys in their
   * account, and signs them out. Returns false if Drift could not be reached. Then
   * everything in this browser is still there.
   */
  const deleteMyData = useCallback(async (): Promise<boolean> => {
    const email = userRef.current?.email ?? null;
    if (email) {
      const isGone = await inKeyQueue(deleteAccountKeys);
      // Without a session the account cannot be asked, which only matters if it has keys.
      if (!isGone && loadSyncMark(email)) return false;
      if (!(await endSession())) return false;
    }
    deleteUserData(email);
    showVisitorStart();
    return true;
  }, [endSession, inKeyQueue, showVisitorStart]);

  /** Moves the visitor's trips and taste into the signed-in account. */
  const addVisitorData = useCallback((): boolean => {
    const email = userRef.current?.email;
    if (!email || !moveVisitorDataToAccount(email)) return false;
    loadStoredPreferences(email);
    return true;
  }, [loadStoredPreferences]);

  /** Counts from the next search on. */
  const setSelectedProvider = useCallback((provider: AIProviderChoice) => {
    const parsed = AIProviderChoiceSchema.safeParse(provider);
    if (!parsed.success) return;
    selectedProviderRef.current = parsed.data;
    setSelectedProviderState(parsed.data);
    savePreferredProvider(parsed.data, userRef.current?.email);
  }, []);

  const saveApiKeys = useCallback((next: UserApiKeys): UserApiKeys => {
    const normalized = normalizeUserApiKeys(next);
    apiKeysRef.current = normalized;
    setApiKeysState(normalized);
    const email = userRef.current?.email;
    saveStoredApiKeys(normalized, email);
    const mark = email ? loadSyncMark(email) : null;
    if (email && mark) {
      // Remembered first, so that it is not lost if there is no connection now.
      saveSyncMark({ ...mark, isDirty: true }, email);
      void inKeyQueue(async () => {
        const known = loadSyncMark(email);
        if (known?.isDirty) await pushKeys(email, known.version);
      });
    }
    return normalized;
  }, [inKeyQueue, pushKeys]);

  /** Off deletes the keys in the account and on the other devices, but not on this one. */
  const setKeySync = useCallback(
    (isOn: boolean): Promise<void> =>
      inKeyQueue(async () => {
        const email = userRef.current?.email;
        if (!email) return;
        setKeySyncStatus("working");
        if (isOn) return pushKeys(email, null);
        if (!(await deleteAccountKeys())) return setKeySyncStatus("failed");
        saveSyncMark(null, email);
        setIsKeySyncOn(false);
        setKeySyncStatus("idle");
      }),
    [inKeyQueue, pushKeys]
  );

  const clearApiKeys = useCallback(() => {
    apiKeysRef.current = {};
    setApiKeysState({});
    const email = userRef.current?.email;
    clearStoredApiKeys(email);
    const mark = email ? loadSyncMark(email) : null;
    if (!email || !mark) return;
    // If the account cannot be reached now, the next sync empties it instead of
    // bringing the keys back.
    saveSyncMark({ ...mark, isDirty: true }, email);
    void setKeySync(false).then(() => {
      if (loadSyncMark(email) && userRef.current?.email === email) setKeySyncStatus("later");
    });
  }, [setKeySync]);

  const testApiKey = useCallback(
    async (
      provider: KeyTestProvider,
      apiKey: string,
      model?: string
    ): Promise<KeyTestResponse> => {
      const parsedReq = KeyTestRequestSchema.safeParse({
        provider,
        apiKey,
        model: model?.trim() || undefined,
      });

      if (!parsedReq.success) {
        return {
          ok: false,
          provider,
          detail: "Enter a valid API key (at least 6 characters).",
          latencyMs: 0,
        };
      }

      const started = performance.now();
      try {
        const res = await fetch("/api/keys/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedReq.data),
        });

        const rawJson: unknown = await res.json().catch(() => null);
        const parsedRes = KeyTestResponseSchema.safeParse(rawJson);
        if (parsedRes.success) {
          return parsedRes.data;
        }

        const fallbackDetail =
          rawJson &&
          typeof rawJson === "object" &&
          ("detail" in rawJson || "error" in rawJson)
            ? String(
                (rawJson as { detail?: unknown; error?: unknown }).detail ??
                  (rawJson as { error?: unknown }).error ??
                  "Key validation failed."
              )
            : `Key check failed (${res.status}).`;

        return {
          ok: false,
          provider,
          detail: fallbackDetail,
          latencyMs: Math.round(performance.now() - started),
        };
      } catch (err) {
        return {
          ok: false,
          provider,
          detail:
            err instanceof Error
              ? err.message
              : "Network error while testing key.",
          latencyMs: Math.round(performance.now() - started),
        };
      }
    },
    []
  );

  const refreshDeckWithCurrentKeys = useCallback(
    async (overrideKeys?: UserApiKeys, overrideProvider?: AIProviderChoice) => {
      if (!userRef.current || !hasCompletedOnboardingRef.current) {
        return;
      }
      const keys = overrideKeys
        ? normalizeUserApiKeys(overrideKeys)
        : apiKeysRef.current;
      const providerToUse = overrideProvider ?? selectedProviderRef.current;
      const hasCustomLiveKey = Boolean(
        keys.geminiApiKey ||
          keys.deepseekApiKey ||
          keys.serpApiKey ||
          keys.searchApiKey ||
          keys.apifyApiToken
      );
      if (hasCustomLiveKey && offlineDemoRef.current) {
        offlineDemoRef.current = false;
        setOfflineDemoState(false);
        syncOfflineQueryParam(false);
      }
      setError(null);
      setNotice(null);
      batchIndexRef.current = 0;
      await executeFetch({
        targetBrief: briefRef.current,
        targetTaste: tasteProfileRef.current,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: providerToUse,
        targetApiKeys: keys,
        useOfflineDemo: offlineDemoRef.current,
        mode: "replace",
      });
    },
    [executeFetch]
  );

  /** Counts from the next search on. */
  const setOfflineDemo = useCallback((enabled: boolean) => {
    offlineDemoRef.current = enabled;
    setOfflineDemoState(enabled);
    syncOfflineQueryParam(enabled);
  }, []);

  /** Stores the list and the switch. The deck hides marked places at once. */
  const changeBeenThere = useCallback(
    (next: BeenThere) => {
      // Undoing must not bring back a card that is hidden now.
      if (skipKey(next) !== skipKey(beenThereRef.current)) {
        dismissPassPrompt();
        rememberSwipe(null);
      }
      beenThereRef.current = next;
      setBeenThere(next);
      saveBeenThere(next, userRef.current?.email);
    },
    [dismissPassPrompt, rememberSwipe]
  );

  const toggleCountry = useCallback(
    (code: string) => {
      const { countries, onlyNew } = beenThereRef.current;
      changeBeenThere({
        onlyNew,
        countries: countries.includes(code)
          ? countries.filter((other) => other !== code)
          : [...countries, code],
      });
    },
    [changeBeenThere]
  );

  const setOnlyNew = useCallback(
    (onlyNew: boolean) => {
      changeBeenThere({ ...beenThereRef.current, onlyNew });
    },
    [changeBeenThere]
  );

  const submitBrief = useCallback(
    async (newBrief: TripBrief, onlyNew = beenThereRef.current.onlyNew) => {
      const parsed = TripBriefSchema.safeParse(newBrief);
      if (!parsed.success) {
        setError("Please check the city, the dates and the budget.");
        return;
      }

      const validBrief = parsed.data;
      const email = userRef.current?.email;
      briefRef.current = validBrief;
      hasCompletedOnboardingRef.current = true;
      deckRef.current = [];
      batchIndexRef.current = 0;

      setBrief(validBrief);
      setHasCompletedOnboarding(true);
      setDeck([]);
      setActiveTab("search");
      dismissPassPrompt();
      changeBeenThere({ ...beenThereRef.current, onlyNew });

      saveTripBrief(validBrief, email);
      saveOnboarded(true, email);

      // A pass is about one search: wrong for January can be right for July.
      const taste = forgetPasses(tasteProfileRef.current);
      tasteProfileRef.current = taste;
      setTasteProfile(taste);
      saveTasteProfile(taste, email);
      setFeedTaste(taste);
      setHiddenFeedPlaces([]);

      await executeFetch({
        targetBrief: validBrief,
        targetTaste: tasteProfileRef.current,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: selectedProviderRef.current,
        targetApiKeys: apiKeysRef.current,
        useOfflineDemo: offlineDemoRef.current,
        mode: "replace",
      });
    },
    [changeBeenThere, dismissPassPrompt, executeFetch]
  );

  /** Remembers the A to B inputs without starting a new swipe search. */
  const rememberLayover = useCallback((request: LayoverRequest) => {
    const nextBrief: TripBrief = {
      ...briefRef.current,
      destinationIata: request.destination.iata,
    };
    briefRef.current = nextBrief;
    setBrief(nextBrief);
    saveTripBrief(nextBrief, userRef.current?.email);
  }, []);

  const maybePrefetch = useCallback(
    (
      nextDeck: ItineraryCard[],
      nextTaste: LearnedTasteProfile,
      nextSaved: ItineraryCard[]
    ) => {
      // More of an older search, or of one with other inputs, waits until it is asked for.
      if (
        !isSearchActiveRef.current ||
        searchInfoRef.current?.inputs !== currentInputs()
      ) {
        return;
      }
      const skipped = countriesToSkip(beenThereRef.current);
      if (leaveOutCountries(nextDeck, skipped).length <= PREFETCH_THRESHOLD) {
        void executeFetch({
          targetBrief: briefRef.current,
          targetTaste: nextTaste,
          targetSaved: nextSaved,
          targetDeck: nextDeck,
          targetProvider: selectedProviderRef.current,
          targetApiKeys: apiKeysRef.current,
          useOfflineDemo: offlineDemoRef.current,
          mode: "append",
        });
      }
    },
    [currentInputs, executeFetch]
  );

  const swipeRight = useCallback(
    (card: ItineraryCard) => {
      if (!deckRef.current.some((item) => item.id === card.id)) {
        return;
      }

      dismissPassPrompt();
      const email = userRef.current?.email;

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const tasteBefore = tasteProfileRef.current;
      const nextTaste = recordSwipe(tasteBefore, card, "save");
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste, email);

      const alreadySaved = savedTripsRef.current.some(
        (saved) =>
          saved.id === card.id ||
          (saved.destinationIata.toUpperCase() ===
            card.destinationIata.toUpperCase() &&
            saved.destinationCity.trim().toLowerCase() ===
              card.destinationCity.trim().toLowerCase())
      );

      const nextSaved = alreadySaved
        ? savedTripsRef.current
        : [card, ...savedTripsRef.current];

      if (!alreadySaved) {
        savedTripsRef.current = nextSaved;
        setSavedTrips(nextSaved);
        saveSavedTrips(nextSaved, email);
      }
      rememberSwipe({ card, tasteBefore, isNewlySaved: !alreadySaved });
      keepSearch();

      maybePrefetch(nextDeck, nextTaste, nextSaved);
    },
    [dismissPassPrompt, keepSearch, maybePrefetch, rememberSwipe]
  );

  const swipeLeft = useCallback(
    (card: ItineraryCard) => {
      if (!deckRef.current.some((item) => item.id === card.id)) {
        return;
      }

      clearPassPromptTimer();
      const email = userRef.current?.email;

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const tasteBefore = tasteProfileRef.current;
      const nextTaste = recordSwipe(tasteBefore, card, "pass");
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste, email);

      rememberSwipe({ card, tasteBefore, isNewlySaved: false });
      keepSearch();

      const expiresAt = Date.now() + PASS_PROMPT_DURATION_MS;
      const promptState: PassPromptState = { card, expiresAt };
      lastPassPromptRef.current = promptState;
      setLastPassPrompt(promptState);
      passPromptTimerRef.current = window.setTimeout(() => {
        if (lastPassPromptRef.current?.expiresAt === expiresAt) {
          lastPassPromptRef.current = null;
          setLastPassPrompt(null);
        }
        passPromptTimerRef.current = null;
      }, PASS_PROMPT_DURATION_MS);

      maybePrefetch(nextDeck, nextTaste, savedTripsRef.current);
    },
    [clearPassPromptTimer, keepSearch, maybePrefetch, rememberSwipe]
  );

  /** Puts the last card back, with taste and saved trips as they were before it. */
  const undoSwipe = useCallback(() => {
    const swipe = lastSwipeRef.current;
    if (!swipe) return;
    const { card, tasteBefore, isNewlySaved } = swipe;
    const email = userRef.current?.email;

    dismissPassPrompt();
    rememberSwipe(null);
    deckRef.current = [
      card,
      ...deckRef.current.filter((item) => item.id !== card.id),
    ];
    setDeck(deckRef.current);
    keepSearch();
    tasteProfileRef.current = tasteBefore;
    setTasteProfile(tasteBefore);
    saveTasteProfile(tasteBefore, email);
    if (isNewlySaved) {
      savedTripsRef.current = savedTripsRef.current.filter(
        (trip) => trip.id !== card.id
      );
      setSavedTrips(savedTripsRef.current);
      saveSavedTrips(savedTripsRef.current, email);
    }
  }, [dismissPassPrompt, keepSearch, rememberSwipe]);

  /** Puts looked-up prices or a changed plan into the deck, so that they stay. */
  const updateDeckTrip = useCallback(
    (card: ItineraryCard) => {
      if (!deckRef.current.some((item) => item.id === card.id)) return;
      deckRef.current = deckRef.current.map((item) => (item.id === card.id ? card : item));
      setDeck(deckRef.current);
      keepSearch();
    },
    [keepSearch]
  );

  const markRevealed = useCallback(
    (id: string) =>
      keepSearch({ revealed: [...(searchInfoRef.current?.revealed ?? []), id] }),
    [keepSearch]
  );

  /** Not for somebody who has just signed out or deleted their data. */
  const keepLayover = useCallback(
    (layover: SavedLayover): boolean =>
      userRef.current !== null && saveLayover(layover, userRef.current.email),
    []
  );

  /** Brings passed trips back, except places the person has been to. Keeps the taste. */
  const restartDeck = useCallback(() => {
    const nextTaste = forgetPasses(tasteProfileRef.current);
    tasteProfileRef.current = nextTaste;
    setTasteProfile(nextTaste);
    saveTasteProfile(nextTaste, userRef.current?.email);
    batchIndexRef.current = 0;
    void searchAgain();
  }, [searchAgain]);

  const attachDislikeReason = useCallback(
    (reason: DislikeReason) => {
      const currentPrompt = lastPassPromptRef.current;
      if (!currentPrompt) return;

      clearPassPromptTimer();
      lastPassPromptRef.current = null;
      setLastPassPrompt(null);

      const nextTaste = applyDislikeReason(
        tasteProfileRef.current,
        currentPrompt.card,
        reason
      );
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste, userRef.current?.email);
    },
    [clearPassPromptTimer]
  );

  const removeSavedTrip = useCallback((id: string) => {
    const email = userRef.current?.email;
    const nextSaved = savedTripsRef.current.filter((trip) => trip.id !== id);
    savedTripsRef.current = nextSaved;
    setSavedTrips(nextSaved);
    saveSavedTrips(nextSaved, email);

    if (tasteProfileRef.current.savedDestinationIds.includes(id)) {
      const nextTaste: LearnedTasteProfile = {
        ...tasteProfileRef.current,
        savedDestinationIds: tasteProfileRef.current.savedDestinationIds.filter(
          (savedId) => savedId !== id
        ),
      };
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste, email);
    }
  }, []);

  const resetTaste = useCallback(() => {
    dismissPassPrompt();
    rememberSwipe(null);
    const email = userRef.current?.email;
    const fresh = resetLearnedTaste(email);
    tasteProfileRef.current = fresh;
    setTasteProfile(fresh);
    saveTasteProfile(fresh, email);
    setFeedTaste(fresh);
  }, [dismissPassPrompt, rememberSwipe]);

  const retryFetch = useCallback(async () => {
    setError(null);
    await executeFetch({
      targetBrief: briefRef.current,
      targetTaste: tasteProfileRef.current,
      targetSaved: savedTripsRef.current,
      targetDeck: [],
      targetProvider: selectedProviderRef.current,
      targetApiKeys: apiKeysRef.current,
      useOfflineDemo: offlineDemoRef.current,
      mode: "replace",
    });
  }, [executeFetch]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearNotice = useCallback(() => {
    setNotice(null);
    setDiagnostics((prev) => prev && { ...prev, warningDetail: undefined });
    const shown = searchInfoRef.current;
    if (!shown) return;
    keepSearch({
      notice: null,
      diagnostics: shown.diagnostics && { ...shown.diagnostics, warningDetail: undefined },
    });
  }, [keepSearch]);

  const updateOnboardingStatus = useCallback((completed: boolean) => {
    hasCompletedOnboardingRef.current = completed;
    setHasCompletedOnboarding(completed);
    saveOnboarded(completed, userRef.current?.email);
  }, []);

  const openProfileSection = useCallback((section: ProfileSection) => {
    setProfileSection(section);
    setActiveTab("profile");
  }, []);

  const tasteInsights: TasteInsights = useMemo(
    () => computeTasteInsights(tasteProfile),
    [tasteProfile]
  );

  const finishKeySetup = useCallback(() => {
    saveKeySetupDone(userRef.current?.email);
    setIsKeySetupPending(false);
  }, []);

  const setDiscoverFilter = useCallback((filter: DiscoverFilter) => {
    setDiscoverFilterState(filter);
    setDiscoverLimit(FEED_PAGE);
    setFeedTaste(tasteProfileRef.current);
  }, []);
  const shuffleDiscoverFeed = useCallback(() => {
    setDiscoverSeed((seed) => seed + 1);
    setDiscoverLimit(FEED_PAGE);
    setFeedTaste(tasteProfileRef.current);
  }, []);
  const loadMoreDiscoverFeed = useCallback(
    () => setDiscoverLimit((limit) => limit + FEED_PAGE),
    []
  );
  const resetDiscoverDismissed = useCallback(() => setHiddenFeedPlaces([]), []);

  /** Learns from a trip in the feed the same way as from a swipe. */
  const learnFromFeed = useCallback((card: ItineraryCard, action: "save" | "pass") => {
    const nextTaste = recordSwipe(tasteProfileRef.current, card, action);
    tasteProfileRef.current = nextTaste;
    setTasteProfile(nextTaste);
    saveTasteProfile(nextTaste, userRef.current?.email);
  }, []);

  /** Saves a trip, or replaces the saved one after its prices or plan changed. */
  const keepTrip = useCallback((card: ItineraryCard) => {
    const isSame = (trip: ItineraryCard) =>
      trip.id === card.id || trip.destinationIata === card.destinationIata;
    const nextSaved = savedTripsRef.current.some(isSame)
      ? savedTripsRef.current.map((trip) => (isSame(trip) ? card : trip))
      : [card, ...savedTripsRef.current];
    savedTripsRef.current = nextSaved;
    setSavedTrips(nextSaved);
    saveSavedTrips(nextSaved, userRef.current?.email);
  }, []);

  const saveFeedTrip = useCallback(
    (card: ItineraryCard) => {
      const isSaved = savedTripsRef.current.some(
        (trip) => trip.destinationIata === card.destinationIata
      );
      if (!isSaved) learnFromFeed(card, "save");
      keepTrip(card);
    },
    [keepTrip, learnFromFeed]
  );

  const dismissFeedTrip = useCallback(
    (card: ItineraryCard) => {
      learnFromFeed(card, "pass");
      setHiddenFeedPlaces((places) => [...places, card.destinationIata]);
    },
    [learnFromFeed]
  );

  const wholeFeed = useMemo(
    () =>
      isHydrated && user && activeTab === "discover"
        ? generateDiscoverFeed({
            brief,
            tasteProfile: feedTaste,
            excludeDestinations: hiddenFeedPlaces,
            excludeCountries: countriesToSkip(beenThere),
            filter: discoverFilter,
            seed: discoverSeed,
          })
        : [],
    [
      activeTab,
      beenThere,
      brief,
      discoverFilter,
      discoverSeed,
      feedTaste,
      hiddenFeedPlaces,
      isHydrated,
      user,
    ]
  );
  const discoverFeed = useMemo(
    () => wholeFeed.slice(0, discoverLimit),
    [wholeFeed, discoverLimit]
  );

  /** What is shown: whatever a search returned, without the marked countries. */
  const shownDeck = useMemo(
    () => leaveOutCountries(deck, countriesToSkip(beenThere)),
    [deck, beenThere]
  );

  const isSearchOutdated = useMemo(
    () =>
      searchInfo !== null &&
      searchInfo.inputs !==
        searchInputsKey({
          brief,
          skippedCountries: countriesToSkip(beenThere),
          provider: selectedProvider,
          apiKeys,
          isBuiltIn: offlineDemo || isSessionEnded,
        }),
    [apiKeys, beenThere, brief, isSessionEnded, offlineDemo, searchInfo, selectedProvider]
  );

  // Coming back leads to the same place, with the same feed.
  const email = user?.email;
  useEffect(() => {
    if (isHydrated && email) saveView({ tab: activeTab, searchMode }, email);
  }, [activeTab, email, isHydrated, searchMode]);
  useEffect(() => {
    if (!isHydrated || !email) return;
    saveFeed(
      {
        filter: discoverFilter,
        seed: discoverSeed,
        limit: discoverLimit,
        hidden: hiddenFeedPlaces,
        taste: feedTaste,
      },
      email
    );
  }, [discoverFilter, discoverLimit, discoverSeed, email, feedTaste, hiddenFeedPlaces, isHydrated]);

  // The server only uses its own keys for people who are signed in.
  const hasSession = user !== null && !isSessionEnded;
  const hasAnyAiKey =
    hasSession &&
    Boolean(
      apiKeys.geminiApiKey ||
        apiKeys.deepseekApiKey ||
        providerStatus?.liveModeAvailable
    );

  // Kiwi.com and trivago answer without a key.
  const hasLiveTravelEngine = hasSession;

  const activeLoadingStages =
    hasLiveTravelEngine && !offlineDemo
      ? LIVE_ENGINE_LOADING_STAGES
      : AI_LOADING_STAGES;
  const loadingStage =
    activeLoadingStages[loadingStageIndex % activeLoadingStages.length];

  return {
    isHydrated,
    suggestedBrief,
    clearSuggestedBrief: useCallback(() => setSuggestedBrief(null), []),
    activeTab,
    setActiveTab,
    searchMode,
    setSearchMode,
    profileSection,
    setProfileSection,
    openProfileSection,

    // Google Auth session
    user,
    hasSession,
    googleOAuthServerReady,
    serverGoogleClientId,
    callbackUrl,
    customGoogleClientId,
    setCustomGoogleClientId,
    authError,
    clearAuthError,
    signInWithGoogleCredential,
    signOut,
    isSessionEnded,
    visitorData,
    addVisitorData,
    hasHiddenAccountTrips,

    // Discover feed
    discoverFilter,
    setDiscoverFilter,
    discoverFeed,
    hasMoreDiscoverFeed: wholeFeed.length > discoverFeed.length,
    shuffleDiscoverFeed,
    loadMoreDiscoverFeed,
    resetDiscoverDismissed,
    discoverSeed,
    feedTaste,
    hiddenFeedPlaces,
    saveFeedTrip,
    dismissFeedTrip,
    keepTrip,
    isKeySetupPending,
    finishKeySetup,

    // This person's brief, taste, saved trips, deck and keys
    brief,
    hasCompletedOnboarding,
    setHasCompletedOnboarding: updateOnboardingStatus,
    tasteProfile,
    tasteInsights,
    savedTrips,
    deck: shownDeck,
    searchInfo,
    isSearchOutdated,
    isSearchStored,
    searchAgain,
    updateDeckTrip,
    markRevealed,
    keepLayover,
    beenThere,
    toggleCountry,
    setOnlyNew,
    selectedProvider,
    setSelectedProvider,
    providerStatus,
    apiKeys,
    saveApiKeys,
    clearApiKeys,
    keySync: {
      isAvailable: isKeySyncAvailable,
      isOn: isKeySyncOn,
      status: keySyncStatus,
      onChange: (isOn: boolean) => void setKeySync(isOn),
    },
    deleteMyData,
    testApiKey,
    hasAnyAiKey,
    hasLiveTravelEngine,
    diagnostics,
    refreshDeckWithCurrentKeys,
    offlineDemo,
    setOfflineDemo,
    isLoading,
    isPrefetching,
    loadingStage,
    error,
    notice,
    lastProviderUsed,
    lastGroundingMode,
    lastPassPrompt,
    submitBrief,
    rememberLayover,
    undoSwipe,
    canUndo: lastSwipe !== null,
    restartDeck,
    swipeRight,
    swipeLeft,
    attachDislikeReason,
    dismissPassPrompt,
    removeSavedTrip,
    resetTaste,
    retryFetch,
    clearError,
    clearNotice,
  };
}

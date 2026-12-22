"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AIProviderChoiceSchema,
  GenerateItinerariesResponseSchema,
  ProviderStatusSchema,
  TripBriefSchema,
  type AIProviderChoice,
  type DislikeReason,
  type GenerateItinerariesRequest,
  type GroundingMode,
  type ItineraryCard,
  type LearnedTasteProfile,
  type ProviderStatus,
  type TripBrief,
} from "@/types/travel";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import {
  applyDislikeReason,
  computeTasteInsights,
  recordSwipe,
  resetLearnedTaste,
  type TasteInsights,
} from "@/lib/preferences/engine";
import {
  DEFAULT_TRIP_BRIEF,
  DEMO_TRIP_BRIEF,
  STORAGE_KEYS,
  createInitialTasteProfile,
  loadOnboarded,
  loadPreferredProvider,
  loadSavedTrips,
  loadTasteProfile,
  loadTripBrief,
  readStoredJson,
  saveOnboarded,
  savePreferredProvider,
  saveSavedTrips,
  saveTasteProfile,
  saveTripBrief,
} from "@/lib/preferences/storage";

export type AppTab = "discover" | "saved" | "taste";

export interface PassPromptState {
  card: ItineraryCard;
  expiresAt: number;
}

const LOADING_STAGES = [
  "Searching routes...",
  "Checking stays...",
  "Curating itineraries...",
] as const;

const PASS_PROMPT_DURATION_MS = 2500;
const PREFETCH_THRESHOLD = 2;
const BATCH_SIZE = 4;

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

export function useTravelApp() {
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("discover");
  const [brief, setBrief] = useState<TripBrief>(DEFAULT_TRIP_BRIEF);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [tasteProfile, setTasteProfile] = useState<LearnedTasteProfile>(() =>
    createInitialTasteProfile()
  );
  const [savedTrips, setSavedTrips] = useState<ItineraryCard[]>([]);
  const [deck, setDeck] = useState<ItineraryCard[]>([]);
  const [selectedProvider, setSelectedProviderState] =
    useState<AIProviderChoice>("auto");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(
    null
  );
  const [offlineDemo, setOfflineDemoState] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastProviderUsed, setLastProviderUsed] = useState<
    "gemini" | "deepseek" | "demo" | null
  >(null);
  const [lastGroundingMode, setLastGroundingMode] =
    useState<GroundingMode | null>(null);
  const [lastPassPrompt, setLastPassPrompt] = useState<PassPromptState | null>(
    null
  );

  // Refs prevent stale closures across rapid swipes and background prefetches
  const briefRef = useRef<TripBrief>(DEFAULT_TRIP_BRIEF);
  const hasCompletedOnboardingRef = useRef(false);
  const tasteProfileRef = useRef<LearnedTasteProfile>(tasteProfile);
  const savedTripsRef = useRef<ItineraryCard[]>([]);
  const deckRef = useRef<ItineraryCard[]>([]);
  const selectedProviderRef = useRef<AIProviderChoice>("auto");
  const offlineDemoRef = useRef(false);

  const isLoadingRef = useRef(false);
  const prefetchInFlightRef = useRef(false);
  const batchIndexRef = useRef(0);
  const requestEpochRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const passPromptTimerRef = useRef<number | null>(null);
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

  const executeFetch = useCallback(
    async (options: {
      targetBrief: TripBrief;
      targetTaste: LearnedTasteProfile;
      targetSaved: ItineraryCard[];
      targetDeck: ItineraryCard[];
      targetProvider: AIProviderChoice;
      useOfflineDemo: boolean;
      mode: "replace" | "append";
    }) => {
      const {
        targetBrief,
        targetTaste,
        targetSaved,
        targetDeck,
        targetProvider,
        useOfflineDemo,
        mode,
      } = options;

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
      }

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
        count: BATCH_SIZE,
        preferredProvider: targetProvider,
        batchIndex: batchIndexRef.current,
      };

      try {
        let parsedResponse;

        if (useOfflineDemo) {
          parsedResponse = generateOfflineBatch(
            payload,
            "Offline demo mode active — showing curated itineraries with live partner booking links."
          );
        } else {
          const response = await fetch("/api/itineraries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal,
          });

          if (!response.ok) {
            let errorMessage = `Unable to curate itineraries (${response.status}).`;
            try {
              const errorBody = (await response.json()) as {
                error?: string;
                message?: string;
              };
              if (errorBody?.error || errorBody?.message) {
                errorMessage = errorBody.error ?? errorBody.message ?? errorMessage;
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
        if (parsedResponse.notice) {
          setNotice(parsedResponse.notice);
        } else if (mode === "replace") {
          setNotice(null);
        }
        batchIndexRef.current += 1;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (epoch !== requestEpochRef.current) {
          return;
        }
        if (mode === "replace") {
          const message =
            err instanceof Error
              ? err.message
              : "Could not reach the itinerary generator. Check your connection or try offline demo mode.";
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
    []
  );

  // Cycle loading stage copy every 1.6s while loading
  useEffect(() => {
    if (!isLoading) return;
    const intervalId = window.setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % LOADING_STAGES.length);
    }, 1600);
    return () => window.clearInterval(intervalId);
  }, [isLoading]);

  // Hydrate client-only state, ?demo=offline flag, and provider capabilities on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrateOnMount() {
      // Microtask yield avoids synchronous setState inside effect and prevents hydration mismatch
      await Promise.resolve();
      if (cancelled) return;

      const params = new URLSearchParams(window.location.search);
      const urlOffline = params.get("demo") === "offline";
      const hasStoredBrief = readStoredJson(STORAGE_KEYS.brief) !== null;

      const storedBrief = loadTripBrief();
      const storedOnboarded = loadOnboarded();
      const storedTaste = loadTasteProfile();
      const storedSaved = loadSavedTrips();
      const storedProvider = loadPreferredProvider();

      const effectiveBrief =
        urlOffline && !hasStoredBrief ? DEMO_TRIP_BRIEF : storedBrief;
      const effectiveOnboarded = storedOnboarded || urlOffline;

      if (urlOffline && !hasStoredBrief) {
        saveTripBrief(effectiveBrief);
      }
      if (urlOffline && !storedOnboarded) {
        saveOnboarded(true);
      }

      briefRef.current = effectiveBrief;
      hasCompletedOnboardingRef.current = effectiveOnboarded;
      tasteProfileRef.current = storedTaste;
      savedTripsRef.current = storedSaved;
      selectedProviderRef.current = storedProvider;
      offlineDemoRef.current = urlOffline;

      setOfflineDemoState(urlOffline);
      setBrief(effectiveBrief);
      setHasCompletedOnboarding(effectiveOnboarded);
      setTasteProfile(storedTaste);
      setSavedTrips(storedSaved);
      setSelectedProviderState(storedProvider);
      setIsHydrated(true);

      // Fetch configured server AI providers in background
      void fetch("/api/providers")
        .then(async (res) => {
          if (!res.ok) return;
          const json: unknown = await res.json();
          const parsed = ProviderStatusSchema.safeParse(json);
          if (parsed.success && !cancelled) {
            setProviderStatus(parsed.data);
          }
        })
        .catch(() => {
          // Non-fatal: app functions via demo fallback or offline mode
        });

      if (effectiveOnboarded) {
        await executeFetch({
          targetBrief: effectiveBrief,
          targetTaste: storedTaste,
          targetSaved: storedSaved,
          targetDeck: [],
          targetProvider: storedProvider,
          useOfflineDemo: urlOffline,
          mode: "replace",
        });
      }
    }

    void hydrateOnMount();

    return () => {
      cancelled = true;
      clearPassPromptTimer();
      abortControllerRef.current?.abort();
    };
  }, [clearPassPromptTimer, executeFetch]);

  const setSelectedProvider = useCallback((provider: AIProviderChoice) => {
    const parsed = AIProviderChoiceSchema.safeParse(provider);
    if (!parsed.success) return;
    selectedProviderRef.current = parsed.data;
    setSelectedProviderState(parsed.data);
    savePreferredProvider(parsed.data);
  }, []);

  const setOfflineDemo = useCallback(
    (enabled: boolean) => {
      offlineDemoRef.current = enabled;
      setOfflineDemoState(enabled);
      syncOfflineQueryParam(enabled);

      if (enabled) {
        setError(null);
        if (
          hasCompletedOnboardingRef.current &&
          deckRef.current.length === 0
        ) {
          void executeFetch({
            targetBrief: briefRef.current,
            targetTaste: tasteProfileRef.current,
            targetSaved: savedTripsRef.current,
            targetDeck: [],
            targetProvider: selectedProviderRef.current,
            useOfflineDemo: true,
            mode: "replace",
          });
        }
      }
    },
    [executeFetch]
  );

  const submitBrief = useCallback(
    async (newBrief: TripBrief) => {
      const parsed = TripBriefSchema.safeParse(newBrief);
      if (!parsed.success) {
        setError("Please double-check your origin, dates, and budget inputs.");
        return;
      }

      const validBrief = parsed.data;
      briefRef.current = validBrief;
      hasCompletedOnboardingRef.current = true;
      deckRef.current = [];
      batchIndexRef.current = 0;

      setBrief(validBrief);
      setHasCompletedOnboarding(true);
      setDeck([]);
      setActiveTab("discover");
      dismissPassPrompt();

      saveTripBrief(validBrief);
      saveOnboarded(true);

      await executeFetch({
        targetBrief: validBrief,
        targetTaste: tasteProfileRef.current,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: selectedProviderRef.current,
        useOfflineDemo: offlineDemoRef.current,
        mode: "replace",
      });
    },
    [dismissPassPrompt, executeFetch]
  );

  const loadDemoBrief = useCallback(async () => {
    await submitBrief(DEMO_TRIP_BRIEF);
  }, [submitBrief]);

  const maybePrefetch = useCallback(
    (
      nextDeck: ItineraryCard[],
      nextTaste: LearnedTasteProfile,
      nextSaved: ItineraryCard[]
    ) => {
      if (nextDeck.length <= PREFETCH_THRESHOLD) {
        void executeFetch({
          targetBrief: briefRef.current,
          targetTaste: nextTaste,
          targetSaved: nextSaved,
          targetDeck: nextDeck,
          targetProvider: selectedProviderRef.current,
          useOfflineDemo: offlineDemoRef.current,
          mode: "append",
        });
      }
    },
    [executeFetch]
  );

  const swipeRight = useCallback(
    (card: ItineraryCard) => {
      if (!deckRef.current.some((item) => item.id === card.id)) {
        return;
      }

      dismissPassPrompt();

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const nextTaste = recordSwipe(tasteProfileRef.current, card, "save");
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste);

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
        saveSavedTrips(nextSaved);
      }

      maybePrefetch(nextDeck, nextTaste, nextSaved);
    },
    [dismissPassPrompt, maybePrefetch]
  );

  const swipeLeft = useCallback(
    (card: ItineraryCard) => {
      if (!deckRef.current.some((item) => item.id === card.id)) {
        return;
      }

      clearPassPromptTimer();

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const nextTaste = recordSwipe(tasteProfileRef.current, card, "pass");
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste);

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
    [clearPassPromptTimer, maybePrefetch]
  );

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
      saveTasteProfile(nextTaste);
    },
    [clearPassPromptTimer]
  );

  const removeSavedTrip = useCallback((id: string) => {
    const nextSaved = savedTripsRef.current.filter((trip) => trip.id !== id);
    savedTripsRef.current = nextSaved;
    setSavedTrips(nextSaved);
    saveSavedTrips(nextSaved);

    if (tasteProfileRef.current.savedDestinationIds.includes(id)) {
      const nextTaste: LearnedTasteProfile = {
        ...tasteProfileRef.current,
        savedDestinationIds: tasteProfileRef.current.savedDestinationIds.filter(
          (savedId) => savedId !== id
        ),
      };
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste);
    }
  }, []);

  const resetTaste = useCallback(() => {
    dismissPassPrompt();
    const fresh = resetLearnedTaste();
    tasteProfileRef.current = fresh;
    setTasteProfile(fresh);
    saveTasteProfile(fresh);
    batchIndexRef.current = 0;

    if (hasCompletedOnboardingRef.current && deckRef.current.length === 0) {
      void executeFetch({
        targetBrief: briefRef.current,
        targetTaste: fresh,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: selectedProviderRef.current,
        useOfflineDemo: offlineDemoRef.current,
        mode: "replace",
      });
    }
  }, [dismissPassPrompt, executeFetch]);

  const retryFetch = useCallback(async () => {
    setError(null);
    await executeFetch({
      targetBrief: briefRef.current,
      targetTaste: tasteProfileRef.current,
      targetSaved: savedTripsRef.current,
      targetDeck: [],
      targetProvider: selectedProviderRef.current,
      useOfflineDemo: offlineDemoRef.current,
      mode: "replace",
    });
  }, [executeFetch]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const updateOnboardingStatus = useCallback((completed: boolean) => {
    hasCompletedOnboardingRef.current = completed;
    setHasCompletedOnboarding(completed);
    saveOnboarded(completed);
  }, []);

  const tasteInsights: TasteInsights = useMemo(
    () => computeTasteInsights(tasteProfile),
    [tasteProfile]
  );

  const loadingStage = LOADING_STAGES[loadingStageIndex];

  return {
    isHydrated,
    activeTab,
    setActiveTab,
    brief,
    hasCompletedOnboarding,
    setHasCompletedOnboarding: updateOnboardingStatus,
    tasteProfile,
    tasteInsights,
    savedTrips,
    deck,
    selectedProvider,
    setSelectedProvider,
    providerStatus,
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
    loadDemoBrief,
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

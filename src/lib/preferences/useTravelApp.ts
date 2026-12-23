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
  type StopoverRequest,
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
  recordSwipe,
  resetLearnedTaste,
  type TasteInsights,
} from "@/lib/preferences/engine";
import {
  DEFAULT_TRIP_BRIEF,
  DEMO_TRIP_BRIEF,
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

export type AppTab = "discover" | "search" | "saved" | "profile";
export type ProfileSection = "taste" | "keys" | "settings";

export interface PassPromptState {
  card: ItineraryCard;
  expiresAt: number;
}

const LIVE_ENGINE_LOADING_STAGES = [
  "Querying live flights...",
  "Fetching exact stays & photos...",
  "Calibrating to your budget...",
] as const;

const AI_LOADING_STAGES = [
  "Searching routes with AI...",
  "Checking stays & budgets...",
  "Curating itineraries...",
] as const;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    "Server Google OAuth is not configured on this deployment. Paste your Google Web Client ID below or configure GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET.",
  session_secret_missing:
    "Sign-in is disabled because this deployment has no session secret. Its administrator needs to set AUTH_SECRET and redeploy.",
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

function mapAuthErrorMessage(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) return "";
  return AUTH_ERROR_MESSAGES[trimmed] ?? trimmed;
}

/**
 * Primary state, Google-account isolation, BYOK key vault, and preference-learning hook for Drift.
 */
export function useTravelApp() {
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("discover");
  const [profileSection, setProfileSection] = useState<ProfileSection>("taste");
  const [discoverFilter, setDiscoverFilterState] =
    useState<DiscoverFilter>("for-you");
  const [discoverSeed, setDiscoverSeed] = useState(0);
  const [discoverLimit, setDiscoverLimit] = useState(8);
  const [dismissedFeedKeys, setDismissedFeedKeys] = useState<string[]>([]);

  // Google Auth session state
  const [authLoading, setAuthLoading] = useState(true);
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

  // Scoped user workspace state
  const [brief, setBrief] = useState<TripBrief>(DEFAULT_TRIP_BRIEF);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [tasteProfile, setTasteProfile] = useState<LearnedTasteProfile>(() =>
    createInitialTasteProfile()
  );
  const [savedTrips, setSavedTrips] = useState<ItineraryCard[]>([]);
  const [deck, setDeck] = useState<ItineraryCard[]>([]);
  const [selectedProvider, setSelectedProviderState] =
    useState<AIProviderChoice>("auto");
  const [apiKeys, setApiKeysState] = useState<UserApiKeys>({});
  const [isKeySetupPending, setIsKeySetupPending] = useState(false);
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

  // Refs prevent stale closures across rapid swipes, auth transitions, and background prefetches
  const userRef = useRef<GoogleUserSession | null>(null);
  const customGoogleClientIdRef = useRef("");
  const briefRef = useRef<TripBrief>(DEFAULT_TRIP_BRIEF);
  const hasCompletedOnboardingRef = useRef(false);
  const tasteProfileRef = useRef<LearnedTasteProfile>(tasteProfile);
  const savedTripsRef = useRef<ItineraryCard[]>([]);
  const deckRef = useRef<ItineraryCard[]>([]);
  const selectedProviderRef = useRef<AIProviderChoice>("auto");
  const apiKeysRef = useRef<UserApiKeys>({});
  const offlineDemoRef = useRef(false);

  const isLoadingRef = useRef(false);
  const prefetchInFlightRef = useRef(false);
  const batchIndexRef = useRef(0);
  const requestEpochRef = useRef(0);
  const authEpochRef = useRef(0);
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

      // Landing Page gates the app: never hit /api/itineraries while unauthenticated
      if (!useOfflineDemo && !userRef.current) {
        return;
      }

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
            headers: buildByokHeaders(targetApiKeys),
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

  const resetInMemoryWorkspace = useCallback(() => {
    requestEpochRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    prefetchInFlightRef.current = false;
    isLoadingRef.current = false;
    batchIndexRef.current = 0;

    dismissPassPrompt();

    const freshTaste = createInitialTasteProfile();
    briefRef.current = DEFAULT_TRIP_BRIEF;
    hasCompletedOnboardingRef.current = false;
    tasteProfileRef.current = freshTaste;
    savedTripsRef.current = [];
    deckRef.current = [];
    selectedProviderRef.current = "auto";
    apiKeysRef.current = {};

    setIsLoading(false);
    setIsPrefetching(false);
    setActiveTab("discover");
    setProfileSection("taste");
    setDiscoverFilterState("for-you");
    setDiscoverSeed(0);
    setDiscoverLimit(8);
    setDismissedFeedKeys([]);
    setBrief(DEFAULT_TRIP_BRIEF);
    setHasCompletedOnboarding(false);
    setTasteProfile(freshTaste);
    setSavedTrips([]);
    setDeck([]);
    setSelectedProviderState("auto");
    setApiKeysState({});
    setIsKeySetupPending(false);
    setError(null);
    setNotice(null);
    setDiagnostics(null);
    setLastProviderUsed(null);
    setLastGroundingMode(null);
  }, [dismissPassPrompt]);

  const hydrateScopedStateForUser = useCallback(
    (account: GoogleUserSession, useOfflineDemo: boolean) => {
      const email = account.email;
      const hasStoredBrief = hasStoredTripBrief(email);

      const storedBrief = loadTripBrief(email);
      const storedOnboarded = loadOnboarded(email);
      const storedTaste = loadTasteProfile(email);
      const storedSaved = loadSavedTrips(email);
      const storedProvider = loadPreferredProvider(email);
      const storedApiKeys = loadApiKeys(email);

      const effectiveBrief =
        useOfflineDemo && !hasStoredBrief ? DEMO_TRIP_BRIEF : storedBrief;
      const effectiveOnboarded = storedOnboarded || useOfflineDemo;

      if (useOfflineDemo && !hasStoredBrief) {
        saveTripBrief(effectiveBrief, email);
      }
      if (useOfflineDemo && !storedOnboarded) {
        saveOnboarded(true, email);
      }

      briefRef.current = effectiveBrief;
      hasCompletedOnboardingRef.current = effectiveOnboarded;
      tasteProfileRef.current = storedTaste;
      savedTripsRef.current = storedSaved;
      selectedProviderRef.current = storedProvider;
      apiKeysRef.current = storedApiKeys;
      deckRef.current = [];
      batchIndexRef.current = 0;

      setBrief(effectiveBrief);
      setHasCompletedOnboarding(effectiveOnboarded);
      setTasteProfile(storedTaste);
      setSavedTrips(storedSaved);
      setSelectedProviderState(storedProvider);
      setApiKeysState(storedApiKeys);
      // Only for a first start in this browser, never for someone already using Drift here.
      setIsKeySetupPending(!effectiveOnboarded && !loadKeySetupDone(email));
      setDeck([]);
      setError(null);
      setNotice(null);
      setDiagnostics(null);

      return {
        effectiveBrief,
        effectiveOnboarded,
        storedTaste,
        storedSaved,
        storedProvider,
        storedApiKeys,
      };
    },
    []
  );

  // Cycle loading stage copy every 1.6s while loading
  useEffect(() => {
    if (!isLoading) return;
    const intervalId = window.setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % 3);
    }, 1600);
    return () => window.clearInterval(intervalId);
  }, [isLoading]);

  // Hydrate URL query params, global Google Client ID, Google Auth session, and server provider status on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrateOnMount() {
      await Promise.resolve();
      if (cancelled) return;

      const mountAuthEpoch = authEpochRef.current;

      const params = new URLSearchParams(window.location.search);
      const urlOffline = params.get("demo") === "offline";
      const rawAuthError = params.get("authError");
      if (rawAuthError) {
        setAuthError(mapAuthErrorMessage(rawAuthError));
        clearAuthErrorQueryParam();
      }

      const storedClientId = loadCustomGoogleClientId();
      customGoogleClientIdRef.current = storedClientId;
      setCustomGoogleClientIdState(storedClientId);

      offlineDemoRef.current = urlOffline;
      setOfflineDemoState(urlOffline);

      const [sessionResult, providersResult] = await Promise.allSettled([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/providers", { cache: "no-store" }),
      ]);

      if (cancelled) return;

      if (providersResult.status === "fulfilled" && providersResult.value.ok) {
        try {
          const providerJson: unknown = await providersResult.value.json();
          const parsedProviderStatus =
            ProviderStatusSchema.safeParse(providerJson);
          if (parsedProviderStatus.success && !cancelled) {
            setProviderStatus(parsedProviderStatus.data);
            if (parsedProviderStatus.data.googleClientId) {
              setServerGoogleClientId((prev) =>
                prev ?? parsedProviderStatus.data.googleClientId ?? null
              );
            }
          }
        } catch {
          // Non-fatal: app functions via BYOK or offline demo mode
        }
      }

      let resolvedUser: GoogleUserSession | null = null;
      if (sessionResult.status === "fulfilled" && sessionResult.value.ok) {
        try {
          const sessionJson: unknown = await sessionResult.value.json();
          const parsedSession = AuthSessionResponseSchema.safeParse(sessionJson);
          if (
            parsedSession.success &&
            !cancelled &&
            mountAuthEpoch === authEpochRef.current
          ) {
            setGoogleOAuthServerReady(
              parsedSession.data.googleOAuthServerReady
            );
            setServerGoogleClientId(parsedSession.data.googleClientId);
            setCallbackUrl(parsedSession.data.callbackUrl);
            if (parsedSession.data.configurationError) {
              setAuthError(
                mapAuthErrorMessage(parsedSession.data.configurationError)
              );
            }
            resolvedUser =
              parsedSession.data.authenticated && parsedSession.data.user
                ? parsedSession.data.user
                : null;
          }
        } catch {
          // Treat malformed session response as unauthenticated
        }
      }

      if (cancelled) return;

      if (mountAuthEpoch === authEpochRef.current) {
        userRef.current = resolvedUser;
        setUser(resolvedUser);
        setAuthLoading(false);
        setIsHydrated(true);

        if (resolvedUser) {
          const hydrated = hydrateScopedStateForUser(resolvedUser, urlOffline);
          if (hydrated.effectiveOnboarded) {
            await executeFetch({
              targetBrief: hydrated.effectiveBrief,
              targetTaste: hydrated.storedTaste,
              targetSaved: hydrated.storedSaved,
              targetDeck: [],
              targetProvider: hydrated.storedProvider,
              targetApiKeys: hydrated.storedApiKeys,
              useOfflineDemo: urlOffline,
              mode: "replace",
            });
          }
        }
      }
    }

    void hydrateOnMount();

    return () => {
      cancelled = true;
      clearPassPromptTimer();
      abortControllerRef.current?.abort();
    };
  }, [clearPassPromptTimer, executeFetch, hydrateScopedStateForUser]);

  const setCustomGoogleClientId = useCallback((clientId: string) => {
    const trimmed = clientId.trim();
    customGoogleClientIdRef.current = trimmed;
    setCustomGoogleClientIdState(trimmed);
    saveCustomGoogleClientId(trimmed);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const refreshSession = useCallback(async (): Promise<GoogleUserSession | null> => {
    const epoch = authEpochRef.current;
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        return userRef.current;
      }
      const rawJson: unknown = await res.json();
      const parsed = AuthSessionResponseSchema.safeParse(rawJson);
      if (!parsed.success || epoch !== authEpochRef.current) {
        return userRef.current;
      }

      setGoogleOAuthServerReady(parsed.data.googleOAuthServerReady);
      setServerGoogleClientId(parsed.data.googleClientId);
      setCallbackUrl(parsed.data.callbackUrl);

      const nextUser =
        parsed.data.authenticated && parsed.data.user
          ? parsed.data.user
          : null;

      const prevEmail = userRef.current?.email.toLowerCase() ?? null;
      const nextEmail = nextUser?.email.toLowerCase() ?? null;

      userRef.current = nextUser;
      setUser(nextUser);

      if (!nextUser) {
        resetInMemoryWorkspace();
        return null;
      }

      if (prevEmail !== nextEmail) {
        const hydrated = hydrateScopedStateForUser(
          nextUser,
          offlineDemoRef.current
        );
        if (hydrated.effectiveOnboarded) {
          void executeFetch({
            targetBrief: hydrated.effectiveBrief,
            targetTaste: hydrated.storedTaste,
            targetSaved: hydrated.storedSaved,
            targetDeck: [],
            targetProvider: hydrated.storedProvider,
            targetApiKeys: hydrated.storedApiKeys,
            useOfflineDemo: offlineDemoRef.current,
            mode: "replace",
          });
        }
      }

      return nextUser;
    } catch {
      return userRef.current;
    } finally {
      if (epoch === authEpochRef.current) {
        setAuthLoading(false);
      }
    }
  }, [executeFetch, hydrateScopedStateForUser, resetInMemoryWorkspace]);

  const signInWithGoogleCredential = useCallback(
    async (credential: string, clientId?: string): Promise<boolean> => {
      const cleanCredential = credential.trim();
      if (!cleanCredential) {
        setAuthError("Missing Google credential token.");
        return false;
      }

      authEpochRef.current += 1;
      const epoch = authEpochRef.current;
      setAuthLoading(true);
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

        userRef.current = verifiedUser.data;
        setUser(verifiedUser.data);
        setAuthError(null);

        const hydrated = hydrateScopedStateForUser(
          verifiedUser.data,
          offlineDemoRef.current
        );
        if (hydrated.effectiveOnboarded) {
          void executeFetch({
            targetBrief: hydrated.effectiveBrief,
            targetTaste: hydrated.storedTaste,
            targetSaved: hydrated.storedSaved,
            targetDeck: [],
            targetProvider: hydrated.storedProvider,
            targetApiKeys: hydrated.storedApiKeys,
            useOfflineDemo: offlineDemoRef.current,
            mode: "replace",
          });
        }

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
      } finally {
        if (epoch === authEpochRef.current) {
          setAuthLoading(false);
        }
      }
    },
    [executeFetch, hydrateScopedStateForUser]
  );

  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clear local session state cleanly even if network fails
    }
    userRef.current = null;
    setUser(null);
    setAuthError(null);
    resetInMemoryWorkspace();
  }, [resetInMemoryWorkspace]);

  /**
   * Signs out and deletes everything stored for this person in this browser. Drift keeps no
   * account data on its server. Returns false, with nothing deleted, if signing out failed.
   */
  const deleteAccount = useCallback(async (): Promise<boolean> => {
    const email = userRef.current?.email;
    if (!email) return false;
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) return false;
    } catch {
      return false;
    }
    authEpochRef.current += 1;
    userRef.current = null;
    resetInMemoryWorkspace();
    deleteUserData(email);
    setUser(null);
    setAuthError(null);
    return true;
  }, [resetInMemoryWorkspace]);

  const finishKeySetup = useCallback(() => {
    saveKeySetupDone(userRef.current?.email);
    setIsKeySetupPending(false);
  }, []);

  const setSelectedProvider = useCallback(
    (
      provider: AIProviderChoice,
      options: { refresh?: boolean; overrideKeys?: UserApiKeys } = {}
    ) => {
      const parsed = AIProviderChoiceSchema.safeParse(provider);
      if (!parsed.success) return;
      const changed = selectedProviderRef.current !== parsed.data;
      selectedProviderRef.current = parsed.data;
      setSelectedProviderState(parsed.data);
      savePreferredProvider(parsed.data, userRef.current?.email);

      const shouldRefresh = options.refresh !== false;
      if (
        shouldRefresh &&
        userRef.current &&
        hasCompletedOnboardingRef.current &&
        (changed || deckRef.current.length === 0)
      ) {
        if (offlineDemoRef.current) {
          offlineDemoRef.current = false;
          setOfflineDemoState(false);
          syncOfflineQueryParam(false);
        }
        setError(null);
        setNotice(null);
        batchIndexRef.current = 0;
        void executeFetch({
          targetBrief: briefRef.current,
          targetTaste: tasteProfileRef.current,
          targetSaved: savedTripsRef.current,
          targetDeck: [],
          targetProvider: parsed.data,
          targetApiKeys: options.overrideKeys ?? apiKeysRef.current,
          useOfflineDemo: false,
          mode: "replace",
        });
      }
    },
    [executeFetch]
  );

  const saveApiKeys = useCallback((next: UserApiKeys): UserApiKeys => {
    const normalized = normalizeUserApiKeys(next);
    apiKeysRef.current = normalized;
    setApiKeysState(normalized);
    saveStoredApiKeys(normalized, userRef.current?.email);
    return normalized;
  }, []);

  const clearApiKeys = useCallback(() => {
    apiKeysRef.current = {};
    setApiKeysState({});
    clearStoredApiKeys(userRef.current?.email);
  }, []);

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

  const setOfflineDemo = useCallback(
    (enabled: boolean) => {
      const changed = offlineDemoRef.current !== enabled;
      offlineDemoRef.current = enabled;
      setOfflineDemoState(enabled);
      syncOfflineQueryParam(enabled);

      if (!userRef.current || !hasCompletedOnboardingRef.current) {
        return;
      }

      if (enabled && (changed || deckRef.current.length === 0)) {
        setError(null);
        batchIndexRef.current = 0;
        void executeFetch({
          targetBrief: briefRef.current,
          targetTaste: tasteProfileRef.current,
          targetSaved: savedTripsRef.current,
          targetDeck: [],
          targetProvider: selectedProviderRef.current,
          targetApiKeys: apiKeysRef.current,
          useOfflineDemo: true,
          mode: "replace",
        });
      } else if (!enabled && changed) {
        setError(null);
        batchIndexRef.current = 0;
        void executeFetch({
          targetBrief: briefRef.current,
          targetTaste: tasteProfileRef.current,
          targetSaved: savedTripsRef.current,
          targetDeck: [],
          targetProvider: selectedProviderRef.current,
          targetApiKeys: apiKeysRef.current,
          useOfflineDemo: false,
          mode: "replace",
        });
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

      saveTripBrief(validBrief, email);
      saveOnboarded(true, email);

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
    [dismissPassPrompt, executeFetch]
  );

  /** Remembers the A to B inputs without starting a new swipe search. */
  const rememberStopoverRequest = useCallback((request: StopoverRequest) => {
    const nextBrief: TripBrief = {
      ...briefRef.current,
      destinationIata: request.destination.iata,
      minStopoverNights: request.minStopoverNights,
      maxStopoverNights: request.maxStopoverNights,
    };
    briefRef.current = nextBrief;
    setBrief(nextBrief);
    saveTripBrief(nextBrief, userRef.current?.email);
  }, []);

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
          targetApiKeys: apiKeysRef.current,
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
      const email = userRef.current?.email;

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const nextTaste = recordSwipe(tasteProfileRef.current, card, "save");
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
      const email = userRef.current?.email;

      const nextDeck = deckRef.current.filter((item) => item.id !== card.id);
      deckRef.current = nextDeck;
      setDeck(nextDeck);

      const nextTaste = recordSwipe(tasteProfileRef.current, card, "pass");
      tasteProfileRef.current = nextTaste;
      setTasteProfile(nextTaste);
      saveTasteProfile(nextTaste, email);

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
    const email = userRef.current?.email;
    const fresh = resetLearnedTaste(email);
    tasteProfileRef.current = fresh;
    setTasteProfile(fresh);
    saveTasteProfile(fresh, email);
    batchIndexRef.current = 0;

    if (
      userRef.current &&
      hasCompletedOnboardingRef.current &&
      deckRef.current.length === 0
    ) {
      void executeFetch({
        targetBrief: briefRef.current,
        targetTaste: fresh,
        targetSaved: savedTripsRef.current,
        targetDeck: [],
        targetProvider: selectedProviderRef.current,
        targetApiKeys: apiKeysRef.current,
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
  }, []);

  const updateOnboardingStatus = useCallback((completed: boolean) => {
    hasCompletedOnboardingRef.current = completed;
    setHasCompletedOnboarding(completed);
    saveOnboarded(completed, userRef.current?.email);
  }, []);

  const openProfileSection = useCallback((section: ProfileSection) => {
    setProfileSection(section);
    setActiveTab("profile");
  }, []);

  const setDiscoverFilter = useCallback((nextFilter: DiscoverFilter) => {
    setDiscoverFilterState(nextFilter);
    setDiscoverLimit(8);
  }, []);

  const shuffleDiscoverFeed = useCallback(() => {
    setDiscoverSeed((prev) => prev + 1);
    setDiscoverLimit(8);
  }, []);

  const loadMoreDiscoverFeed = useCallback(() => {
    setDiscoverLimit((prev) => Math.min(27, prev + 8));
  }, []);

  const resetDiscoverDismissed = useCallback(() => {
    setDismissedFeedKeys([]);
  }, []);

  const saveFeedTrip = useCallback((card: ItineraryCard) => {
    const email = userRef.current?.email;
    const nextTaste = recordSwipe(tasteProfileRef.current, card, "save");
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

    if (!alreadySaved) {
      const nextSaved = [card, ...savedTripsRef.current];
      savedTripsRef.current = nextSaved;
      setSavedTrips(nextSaved);
      saveSavedTrips(nextSaved, email);
    }
  }, []);

  const dismissFeedTrip = useCallback((card: ItineraryCard) => {
    const email = userRef.current?.email;
    const nextTaste = recordSwipe(tasteProfileRef.current, card, "pass");
    tasteProfileRef.current = nextTaste;
    setTasteProfile(nextTaste);
    saveTasteProfile(nextTaste, email);

    const cityKey = card.destinationCity.trim().toLowerCase();
    setDismissedFeedKeys((prev) =>
      prev.includes(cityKey) ? prev : [...prev, cityKey]
    );
  }, []);

  const allDiscoverFeed = useMemo(
    () =>
      isHydrated && user
        ? generateDiscoverFeed({
            brief,
            tasteProfile,
            excludeDestinations: [
              ...dismissedFeedKeys,
              ...tasteProfile.excludedDestinations,
            ],
            filter: discoverFilter,
            seed: discoverSeed,
            count: 27,
          })
        : [],
    [
      isHydrated,
      user,
      brief,
      tasteProfile,
      dismissedFeedKeys,
      discoverFilter,
      discoverSeed,
    ]
  );

  const discoverFeed = useMemo(
    () => allDiscoverFeed.slice(0, discoverLimit),
    [allDiscoverFeed, discoverLimit]
  );

  const hasMoreDiscoverFeed = allDiscoverFeed.length > discoverFeed.length;

  const tasteInsights: TasteInsights = useMemo(
    () => computeTasteInsights(tasteProfile),
    [tasteProfile]
  );

  const hasAnyAiKey = Boolean(
    apiKeys.geminiApiKey ||
      apiKeys.deepseekApiKey ||
      providerStatus?.liveModeAvailable
  );

  const hasLiveTravelEngine = Boolean(
    apiKeys.serpApiKey ||
      apiKeys.searchApiKey ||
      apiKeys.apifyApiToken ||
      (providerStatus?.liveTravelEngines?.length ?? 0) > 0
  );

  const activeLoadingStages =
    hasLiveTravelEngine && !offlineDemo
      ? LIVE_ENGINE_LOADING_STAGES
      : AI_LOADING_STAGES;
  const loadingStage =
    activeLoadingStages[loadingStageIndex % activeLoadingStages.length];

  return {
    isHydrated,
    activeTab,
    setActiveTab,
    profileSection,
    setProfileSection,
    openProfileSection,

    // Discover Feed
    discoverFilter,
    setDiscoverFilter,
    discoverFeed,
    hasMoreDiscoverFeed,
    shuffleDiscoverFeed,
    loadMoreDiscoverFeed,
    resetDiscoverDismissed,
    saveFeedTrip,
    dismissFeedTrip,

    // Google Auth session
    authLoading,
    user,
    googleOAuthServerReady,
    serverGoogleClientId,
    callbackUrl,
    customGoogleClientId,
    setCustomGoogleClientId,
    authError,
    clearAuthError,
    signInWithGoogleCredential,
    signOut,
    refreshSession,

    // Scoped Trip Brief, Taste, Saved, Deck & BYOK Vault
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
    apiKeys,
    saveApiKeys,
    clearApiKeys,
    isKeySetupPending,
    finishKeySetup,
    deleteAccount,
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
    rememberStopoverRequest,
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

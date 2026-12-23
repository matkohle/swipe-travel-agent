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
  loadCustomGoogleClientId,
  loadOnboarded,
  loadPreferredProvider,
  loadSavedTrips,
  loadTasteProfile,
  loadTripBrief,
  normalizeUserApiKeys,
  saveApiKeys as saveStoredApiKeys,
  saveCustomGoogleClientId,
  saveOnboarded,
  savePreferredProvider,
  saveSavedTrips,
  saveTasteProfile,
  saveTripBrief,
} from "@/lib/preferences/storage";
import { canSearchLive } from "@/lib/preferences/liveAccess";
import {
  findVisitorData,
  hasAccountTrips,
  moveVisitorDataToAccount,
} from "@/lib/preferences/visitorData";

export type AppTab = "discover" | "search" | "saved" | "profile";
export type ProfileSection = "taste" | "settings" | "advanced";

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
    "Google sign-in is not set up on this server. You can add a Google Web Client ID below.",
  session_secret_missing:
    "Sign-in is off because this server has no session secret. Its administrator needs to set AUTH_SECRET and redeploy.",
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
  "Your sign-in has ended, so these are built-in trips with estimated prices. Sign in again in Profile → Advanced.";

/** Set in this tab when leaving for Google, to come back to where sign-in was started. */
const SIGN_IN_STARTED_KEY = "drift:sign-in-started";
/** Drift opens for a visitor when the session check takes longer than this. */
const SESSION_CHECK_TIMEOUT_MS = 8000;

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

/** The code can come from the URL, so an unknown one is never shown as text. */
function mapAuthErrorMessage(code: string): string {
  return Object.hasOwn(AUTH_ERROR_MESSAGES, code)
    ? AUTH_ERROR_MESSAGES[code]
    : UNKNOWN_AUTH_ERROR;
}

/** Call this right before leaving for Google's sign-in page. */
export function rememberSignInStarted(): void {
  try {
    window.sessionStorage.setItem(SIGN_IN_STARTED_KEY, "1");
  } catch {
    // Without it, Drift simply opens on its first tab after signing in
  }
}

function takeSignInStarted(): boolean {
  try {
    const isStarted = window.sessionStorage.getItem(SIGN_IN_STARTED_KEY) !== null;
    window.sessionStorage.removeItem(SIGN_IN_STARTED_KEY);
    return isStarted;
  } catch {
    return false;
  }
}

/**
 * Primary state for Drift. Everything works for a visitor, whose data is stored
 * without an email. Signing in switches to that account's own data.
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
  const [deck, setDeck] = useState<ItineraryCard[]>([]);
  const [selectedProvider, setSelectedProviderState] =
    useState<AIProviderChoice>("auto");
  const [apiKeys, setApiKeysState] = useState<UserApiKeys>({});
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
  const providerStatusRef = useRef<ProviderStatus | null>(null);
  const isSessionEndedRef = useRef(false);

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

      const useBuiltInTrips =
        useOfflineDemo ||
        isSessionEndedRef.current ||
        !canSearchLive(
          userRef.current !== null,
          targetApiKeys,
          providerStatusRef.current
        );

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
    []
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
      if (!hasStoredTripBrief(email)) saveTripBrief(DEMO_TRIP_BRIEF, email);
      if (!loadOnboarded(email)) saveOnboarded(true, email);
    }

    briefRef.current = loadTripBrief(email);
    hasCompletedOnboardingRef.current = loadOnboarded(email);
    tasteProfileRef.current = loadTasteProfile(email);
    savedTripsRef.current = loadSavedTrips(email);
    selectedProviderRef.current = loadPreferredProvider(email);
    // Keys only work with a session, so a visitor has none.
    apiKeysRef.current = email ? loadApiKeys(email) : {};

    setBrief(briefRef.current);
    setHasCompletedOnboarding(hasCompletedOnboardingRef.current);
    setTasteProfile(tasteProfileRef.current);
    setSavedTrips(savedTripsRef.current);
    setSelectedProviderState(selectedProviderRef.current);
    setApiKeysState(apiKeysRef.current);
    setVisitorData(email ? findVisitorData(email) : null);
    setHasHiddenAccountTrips(!email && hasAccountTrips());
  }, []);

  /** Switches to one person's data. Nothing of the previous person stays in memory. */
  const openWorkspace = useCallback(
    (email: string | null) => {
      requestEpochRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      prefetchInFlightRef.current = false;
      isLoadingRef.current = false;
      batchIndexRef.current = 0;
      deckRef.current = [];

      dismissPassPrompt();
      setIsLoading(false);
      setIsPrefetching(false);
      setDiscoverFilterState("for-you");
      setDiscoverSeed(0);
      setDiscoverLimit(8);
      setDismissedFeedKeys([]);
      setDeck([]);
      setError(null);
      setNotice(null);
      setDiagnostics(null);
      setLastProviderUsed(null);
      setLastGroundingMode(null);

      loadStoredPreferences(email);
      if (hasCompletedOnboardingRef.current) void searchAgain();
    },
    [dismissPassPrompt, loadStoredPreferences, searchAgain]
  );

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
      const isBackFromGoogle = takeSignInStarted();

      const storedClientId = loadCustomGoogleClientId();
      customGoogleClientIdRef.current = storedClientId;
      setCustomGoogleClientIdState(storedClientId);

      offlineDemoRef.current = params.get("demo") === "offline";
      setOfflineDemoState(offlineDemoRef.current);

      const providersLoaded = loadProviderStatus();
      const session = await loadSession();
      const sessionUser = session?.authenticated ? session.user : null;
      // A signed-in person's first search depends on which keys the server has.
      if (sessionUser) await providersLoaded;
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
      if (rawAuthError || (isBackFromGoogle && sessionUser)) {
        setProfileSection("advanced");
        setActiveTab("profile");
      }

      userRef.current = sessionUser;
      setUser(sessionUser);
      openWorkspace(sessionUser?.email ?? null);
      setIsHydrated(true);
    }

    void hydrateOnMount();

    return () => {
      cancelled = true;
      clearPassPromptTimer();
      abortControllerRef.current?.abort();
    };
  }, [clearPassPromptTimer, openWorkspace]);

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
        setUser(verifiedUser.data);
        setIsSessionEnded(false);
        setAuthError(null);
        if (!isSamePerson) openWorkspace(verifiedUser.data.email);
        else if (hasCompletedOnboardingRef.current) void searchAgain();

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
    [openWorkspace, searchAgain]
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
    setActiveTab("discover");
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
   * Deletes everything stored for this person in this browser, and signs them out if
   * they were signed in. Drift keeps no account data on its server. Returns false, with
   * nothing deleted, if signing out failed.
   */
  const deleteMyData = useCallback(async (): Promise<boolean> => {
    const email = userRef.current?.email ?? null;
    if (email && !(await endSession())) return false;
    deleteUserData(email);
    showVisitorStart();
    return true;
  }, [endSession, showVisitorStart]);

  /** Moves the visitor's trips and taste into the signed-in account. */
  const addVisitorData = useCallback((): boolean => {
    const email = userRef.current?.email;
    if (!email || !moveVisitorDataToAccount(email)) return false;
    const isFirstSearch = !hasCompletedOnboardingRef.current;
    loadStoredPreferences(email);
    if (isFirstSearch && hasCompletedOnboardingRef.current) void searchAgain();
    return true;
  }, [loadStoredPreferences, searchAgain]);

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

      if (!hasCompletedOnboardingRef.current) {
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

    if (hasCompletedOnboardingRef.current && deckRef.current.length === 0) {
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
      isHydrated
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

  // The server only uses its own keys for people who are signed in.
  const hasSession = user !== null && !isSessionEnded;
  const hasAnyAiKey =
    hasSession &&
    Boolean(
      apiKeys.geminiApiKey ||
        apiKeys.deepseekApiKey ||
        providerStatus?.liveModeAvailable
    );

  const hasLiveTravelEngine =
    hasSession &&
    Boolean(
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

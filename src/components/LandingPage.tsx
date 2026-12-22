"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  Plane,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";
import { generateDestinationFallbackSvg } from "@/lib/constants/images";

interface GoogleAccountsIdCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleAccountsIdCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
    }
  ) => void;
  disableAutoSelect?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi;
      };
    };
  }
}

interface LandingPageProps {
  googleOAuthServerReady: boolean;
  serverGoogleClientId: string | null;
  callbackUrl: string;
  customGoogleClientId: string;
  onSetCustomGoogleClientId: (clientId: string) => void;
  authError: string | null;
  onClearAuthError: () => void;
  onSignInWithGoogleCredential: (
    credential: string,
    clientId?: string
  ) => Promise<unknown> | void;
}

interface ShowcaseCard {
  id: string;
  city: string;
  country: string;
  tagline: string;
  imageUrl: string;
  accentColor: string;
  glassBadge: string;
  priceLabel: string;
  metaLabel: string;
  restRotate: number;
}

const SHOWCASE_CARDS: ShowcaseCard[] = [
  {
    id: "lisbon",
    city: "Lisbon",
    country: "Portugal",
    tagline: "Tram 28 hills, Atlantic light & tiled courtyards",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Lisbon_%2836831596786%29_%28cropped%29.jpg/3840px-Lisbon_%2836831596786%29_%28cropped%29.jpg",
    accentColor: "#C86D51",
    glassBadge: "Live Fare · €184",
    priceLabel: "€890 total",
    metaLabel: "TAP · Nonstop · 5d",
    restRotate: -4.5,
  },
  {
    id: "san-sebastian",
    city: "San Sebastián",
    country: "Spain",
    tagline: "La Concha bay walks & evening pintxos",
    imageUrl:
      "https://upload.wikimedia.org/wikipedia/commons/f/f4/San_Sebasti%C3%A1n_-_Ayuntamiento_10.jpg",
    accentColor: "#1F6E8C",
    glassBadge: "Exact Airbnb · €112/nt",
    priceLabel: "€945 total",
    metaLabel: "★ 4.94 · Superhost",
    restRotate: 0,
  },
  {
    id: "kyoto",
    city: "Kyoto",
    country: "Japan",
    tagline: "Cedar temples, quiet canals & morning matcha",
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg/3840px-Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg",
    accentColor: "#A64B3A",
    glassBadge: "Under by €210",
    priceLabel: "€1,490 total",
    metaLabel: "ANA · Direct · 7d",
    restRotate: 4.5,
  },
];

function GoogleColorG() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.38-2.27V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.11C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

const EMPTY_SUBSCRIBE = () => () => {};

function getClientOrigin(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

function getServerOrigin(): string {
  return "";
}

export function LandingPage({
  googleOAuthServerReady,
  serverGoogleClientId,
  callbackUrl,
  customGoogleClientId,
  onSetCustomGoogleClientId,
  authError,
  onClearAuthError,
  onSignInWithGoogleCredential,
}: LandingPageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
  const signInSectionRef = useRef<HTMLDivElement | null>(null);

  const [isSetupDrawerOpen, setIsSetupDrawerOpen] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState(customGoogleClientId);
  const [clientIdInputError, setClientIdInputError] = useState<string | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<"origin" | "redirect" | null>(
    null
  );
  const [gsiReadyClientId, setGsiReadyClientId] = useState<string | null>(null);
  const [gsiErrorClientId, setGsiErrorClientId] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [activeCardId, setActiveCardId] = useState<string>("san-sebastian");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const originUrl = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getClientOrigin,
    getServerOrigin
  );

  const effectiveGoogleClientId = (
    serverGoogleClientId ||
    customGoogleClientId ||
    ""
  ).trim();
  const gsiReady =
    Boolean(effectiveGoogleClientId) &&
    gsiReadyClientId === effectiveGoogleClientId;
  const gsiLoadFailed =
    Boolean(effectiveGoogleClientId) &&
    gsiErrorClientId === effectiveGoogleClientId;

  const resolvedRedirectUri = useMemo(() => {
    if (!originUrl) return callbackUrl || "/api/auth/callback/google";
    if (callbackUrl && /^https?:\/\//i.test(callbackUrl)) {
      return callbackUrl;
    }
    const cleanPath = callbackUrl?.startsWith("/")
      ? callbackUrl
      : "/api/auth/callback/google";
    return `${originUrl}${cleanPath}`;
  }, [originUrl, callbackUrl]);

  // Dynamically load Google Identity Services script and render official button when Client ID exists
  useEffect(() => {
    if (!effectiveGoogleClientId) {
      return;
    }

    let cancelled = false;

    const initializeGsi = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      const container = gsiContainerRef.current;
      if (!gsi || !container) return;

      const prefersDark =
        document.documentElement.getAttribute("data-theme") === "dark" ||
        (document.documentElement.getAttribute("data-theme") !== "light" &&
          window.matchMedia?.("(prefers-color-scheme: dark)").matches);

      try {
        gsi.initialize({
          client_id: effectiveGoogleClientId,
          callback: async (response) => {
            if (!response.credential) return;
            setIsSigningIn(true);
            try {
              await onSignInWithGoogleCredential(
                response.credential,
                effectiveGoogleClientId
              );
            } finally {
              if (!cancelled) {
                setIsSigningIn(false);
              }
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        container.innerHTML = "";
        gsi.renderButton(container, {
          theme: prefersDark ? "filled_black" : "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
          logo_alignment: "left",
          width: 280,
        });
        setGsiErrorClientId(null);
        setGsiReadyClientId(effectiveGoogleClientId);
      } catch {
        setGsiErrorClientId(effectiveGoogleClientId);
      }
    };

    if (window.google?.accounts?.id) {
      void Promise.resolve().then(initializeGsi);
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    if (existingScript) {
      const onLoad = () => initializeGsi();
      const onError = () => {
        if (!cancelled) setGsiErrorClientId(effectiveGoogleClientId);
      };
      existingScript.addEventListener("load", onLoad);
      existingScript.addEventListener("error", onError);
      return () => {
        cancelled = true;
        existingScript.removeEventListener("load", onLoad);
        existingScript.removeEventListener("error", onError);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => initializeGsi();
    script.onerror = () => {
      if (!cancelled) setGsiErrorClientId(effectiveGoogleClientId);
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [effectiveGoogleClientId, onSignInWithGoogleCredential]);

  const handleCopy = async (kind: "origin" | "redirect", value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === kind ? null : prev));
      }, 2000);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = clientIdDraft.trim();
    if (!cleaned) {
      setClientIdInputError("Paste your Google Web OAuth Client ID first.");
      return;
    }
    if (!cleaned.includes(".apps.googleusercontent.com")) {
      setClientIdInputError(
        "Google Web Client IDs end with .apps.googleusercontent.com"
      );
      return;
    }
    setClientIdInputError(null);
    onClearAuthError();
    onSetCustomGoogleClientId(cleaned);
    setIsSetupDrawerOpen(false);
  };

  const scrollToSignIn = () => {
    signInSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
    if (!effectiveGoogleClientId && !googleOAuthServerReady) {
      setIsSetupDrawerOpen(true);
    }
  };

  return (
    <div
      className="hero-mesh min-h-dvh w-full"
      style={{ backgroundColor: "var(--bg-grouped)", color: "var(--label)" }}
    >
      {/* Floating Top Liquid Glass Navigation Bar */}
      <div
        className="sticky top-0 z-30 px-4 pt-3"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}
      >
        <header className="glass-bar mx-auto flex max-w-[1060px] items-center justify-between gap-3 rounded-full px-3 py-1.5 sm:px-4">
          <a
            href="#top"
            className="flex min-h-[44px] items-center rounded-full px-2 sm:px-1 no-underline"
            aria-label="Drift home"
          >
            <span className="hidden sm:inline-flex">
              <DriftLogo size="sm" showWordmark />
            </span>
            <span
              className="sm:hidden text-[1.0625rem] font-bold tracking-[-0.025em]"
              style={{ color: "var(--label)" }}
            >
              Drift
            </span>
          </a>

          <nav
            className="hidden md:flex items-center gap-1"
            aria-label="Landing sections"
          >
            <a
              href="#how-it-works"
              className="inline-flex min-h-[44px] items-center rounded-full px-4 t-subhead font-medium no-underline transition-colors"
              style={{ color: "var(--label-2)" }}
            >
              How it works
            </a>
            <a
              href="#live-data"
              className="inline-flex min-h-[44px] items-center rounded-full px-4 t-subhead font-medium no-underline transition-colors"
              style={{ color: "var(--label-2)" }}
            >
              Live Data
            </a>
          </nav>

          {googleOAuthServerReady ? (
            <a
              href="/api/auth/google"
              className="glass-pill-active inline-flex min-h-[44px] items-center gap-2 rounded-full px-3.5 sm:px-4 t-subhead font-semibold no-underline transition-transform active:scale-[0.98]"
              style={{ color: "var(--label)" }}
            >
              <GoogleColorG />
              <span className="hidden sm:inline">Sign in with Google</span>
              <span className="sm:hidden">Sign in</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={scrollToSignIn}
              className="glass-pill-active inline-flex min-h-[44px] items-center gap-2 rounded-full px-3.5 sm:px-4 t-subhead font-semibold transition-transform active:scale-[0.98] cursor-pointer"
              style={{ color: "var(--label)" }}
            >
              <GoogleColorG />
              <span className="hidden sm:inline">Sign in with Google</span>
              <span className="sm:hidden">Sign in</span>
            </button>
          )}
        </header>
      </div>

      <main
        id="top"
        className="mx-auto max-w-[1060px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 64px)" }}
      >
        {/* Hero Headline + Emblem + Google Sign-In Gate */}
        <section className="mx-auto flex max-w-[660px] flex-col items-center text-center">
          <div className="mb-5">
            <DriftLogo size="lg" animated showWordmark={false} />
          </div>

          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
            className="font-bold tracking-[-0.03em] leading-[1.06]"
            style={{
              fontSize: "clamp(2.35rem, 6vw, 3.85rem)",
              color: "var(--label)",
            }}
          >
            Travel, distilled.
          </motion.h1>

          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.35,
              delay: prefersReducedMotion ? 0 : 0.06,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="mt-3.5 max-w-[44ch] t-title-3 font-normal leading-snug t-secondary"
          >
            Real flights. Exact Airbnb &amp; hotel listings. Strictly under your
            budget.
          </motion.p>

          {/* Primary Google Mail Sign-In Module */}
          <motion.div
            ref={signInSectionRef}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.38,
              delay: prefersReducedMotion ? 0 : 0.12,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="apple-card mt-8 w-full max-w-[480px] p-5 sm:p-6 text-left shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="t-headline">Sign in with Google Mail</h2>
                <p className="t-footnote t-secondary mt-0.5">
                  Required to unlock personalized itineraries and your BYOK key
                  vault.
                </p>
              </div>
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--accent-text)",
                }}
                aria-hidden="true"
              >
                <Lock className="h-4 w-4" strokeWidth={2} />
              </span>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-[14px] px-3.5 py-2.5"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--red-text)",
                }}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="h-4 w-4 shrink-0 mt-0.5"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <span className="t-footnote font-medium">{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={onClearAuthError}
                  aria-label="Dismiss sign-in error"
                  className="flex h-[44px] w-[44px] -my-2 -mr-2 shrink-0 items-center justify-center rounded-full cursor-pointer"
                  style={{ color: "var(--label-2)" }}
                >
                  <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            )}

            {effectiveGoogleClientId ? (
              <div className="space-y-3">
                {/* Official Google Identity Services Button */}
                <div className="flex flex-col items-center justify-center rounded-[16px] px-3 py-3" style={{ background: "var(--bg-grouped)" }}>
                  <div
                    ref={gsiContainerRef}
                    className="flex min-h-[44px] items-center justify-center"
                  />
                  {!gsiReady && !gsiLoadFailed && (
                    <span className="t-caption-1 t-secondary mt-1.5">
                      Loading Google Sign-In…
                    </span>
                  )}
                  {isSigningIn && (
                    <span className="t-caption-1 t-accent mt-1.5 font-medium">
                      Verifying Google session…
                    </span>
                  )}
                  {gsiLoadFailed && (
                    <p className="t-caption-1 t-secondary text-center mt-1.5">
                      Google Sign-In script could not load. Check your connection
                      or Client ID origin settings.
                    </p>
                  )}
                </div>

                {googleOAuthServerReady && (
                  <a
                    href="/api/auth/google"
                    className="apple-btn apple-btn--prominent w-full no-underline"
                  >
                    <GoogleColorG />
                    <span>Continue with Google</span>
                  </a>
                )}

                {!serverGoogleClientId && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="t-caption-1 t-secondary truncate">
                      Client ID: {effectiveGoogleClientId.slice(0, 18)}…
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setClientIdDraft(customGoogleClientId);
                        setClientIdInputError(null);
                        setIsSetupDrawerOpen((prev) => !prev);
                      }}
                      className="min-h-[44px] min-w-[44px] px-2 -my-2 t-footnote font-semibold cursor-pointer shrink-0"
                      style={{ color: "var(--accent-text)" }}
                    >
                      {isSetupDrawerOpen ? "Close" : "Change Client ID"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {googleOAuthServerReady ? (
                  <a
                    href="/api/auth/google"
                    className="apple-btn apple-btn--prominent w-full no-underline"
                  >
                    <GoogleColorG />
                    <span>Continue with Google</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsSetupDrawerOpen((prev) => !prev)}
                    aria-expanded={isSetupDrawerOpen}
                    className="apple-btn apple-btn--prominent w-full"
                  >
                    <GoogleColorG />
                    <span>Sign in with Google</span>
                    <ArrowRight
                      className="h-4 w-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </button>
                )}

                {!googleOAuthServerReady && (
                  <p className="t-caption-1 t-secondary text-center">
                    Add your free Google Cloud Web Client ID once to enable
                    instant Google Mail verification.
                  </p>
                )}
              </div>
            )}

            {/* Guided Setup Drawer for Google OAuth Web Client ID */}
            {isSetupDrawerOpen && !serverGoogleClientId && (
              <div
                className="mt-4 pt-4 space-y-3.5"
                style={{ borderTop: "0.5px solid var(--separator)" }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="t-subhead font-semibold">
                      30-Second Google OAuth Setup
                    </span>
                    <a
                      href="https://console.cloud.google.com/apis/credentials"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1 -my-2 t-caption-1 font-semibold no-underline"
                      style={{ color: "var(--accent-text)" }}
                    >
                      <span>Open Google Cloud</span>
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                  <ol className="space-y-1 t-caption-1 t-secondary list-decimal pl-4">
                    <li>
                      Create an <strong>OAuth 2.0 Client ID</strong> (type:{" "}
                      <strong>Web application</strong>).
                    </li>
                    <li>
                      Add the Authorized JavaScript Origin and Redirect URI
                      below.
                    </li>
                    <li>
                      Paste your <code>...apps.googleusercontent.com</code>{" "}
                      Client ID to sign in immediately.
                    </li>
                  </ol>
                </div>

                {/* 1-Click Copy Origin */}
                <div
                  className="rounded-[14px] p-3 space-y-2"
                  style={{ background: "var(--bg-grouped)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="t-caption-2 font-semibold uppercase tracking-wide t-secondary">
                        Authorized JavaScript Origin
                      </div>
                      <div className="t-caption-1 font-mono truncate mt-0.5">
                        {originUrl || "http://localhost:3000"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          "origin",
                          originUrl || "http://localhost:3000"
                        )
                      }
                      className="apple-btn apple-btn--tinted shrink-0"
                      style={{ padding: "0 12px", fontSize: "0.8125rem" }}
                    >
                      {copiedKey === "origin" ? (
                        <>
                          <Check
                            className="h-3.5 w-3.5"
                            style={{ color: "var(--green-text)" }}
                            strokeWidth={2.4}
                            aria-hidden="true"
                          />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy
                            className="h-3.5 w-3.5"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div
                    className="pt-2 flex items-center justify-between gap-2"
                    style={{ borderTop: "0.5px solid var(--separator)" }}
                  >
                    <div className="min-w-0">
                      <div className="t-caption-2 font-semibold uppercase tracking-wide t-secondary">
                        Authorized Redirect URI
                      </div>
                      <div className="t-caption-1 font-mono truncate mt-0.5">
                        {resolvedRedirectUri}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy("redirect", resolvedRedirectUri)
                      }
                      className="apple-btn apple-btn--tinted shrink-0"
                      style={{ padding: "0 12px", fontSize: "0.8125rem" }}
                    >
                      {copiedKey === "redirect" ? (
                        <>
                          <Check
                            className="h-3.5 w-3.5"
                            style={{ color: "var(--green-text)" }}
                            strokeWidth={2.4}
                            aria-hidden="true"
                          />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy
                            className="h-3.5 w-3.5"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Client ID Input Form */}
                <form onSubmit={handleSaveClientId} className="space-y-2.5">
                  <label className="block">
                    <span className="t-caption-1 font-semibold t-secondary block mb-1">
                      Google Web Client ID
                    </span>
                    <input
                      type="text"
                      value={clientIdDraft}
                      onChange={(e) => {
                        setClientIdDraft(e.target.value);
                        if (clientIdInputError) setClientIdInputError(null);
                      }}
                      placeholder="1234567890-xyz.apps.googleusercontent.com"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full min-h-[44px] rounded-[12px] px-3 t-footnote outline-none"
                      style={{
                        background: "var(--fill-2)",
                        color: "var(--label)",
                      }}
                    />
                  </label>

                  {clientIdInputError && (
                    <p
                      role="alert"
                      className="t-caption-1 font-medium"
                      style={{ color: "var(--red-text)" }}
                    >
                      {clientIdInputError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="apple-btn apple-btn--prominent flex-1"
                    >
                      <CheckCircle2
                        className="h-4 w-4"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                      <span>Activate Google Sign-In</span>
                    </button>
                    {customGoogleClientId && (
                      <button
                        type="button"
                        onClick={() => {
                          onSetCustomGoogleClientId("");
                          setClientIdDraft("");
                          setIsSetupDrawerOpen(false);
                        }}
                        className="apple-btn apple-btn--tinted"
                        style={{ color: "var(--red-text)", padding: "0 14px" }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </motion.div>
        </section>

        {/* Interactive Fanned 3-Card Showcase */}
        <section
          aria-label="Featured live itinerary previews"
          className="mt-14 sm:mt-16"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-0 md:items-center md:px-4">
            {SHOWCASE_CARDS.map((card, index) => {
              const isSelected = activeCardId === card.id;
              const fallbackSrc = generateDestinationFallbackSvg(
                card.city,
                card.country,
                card.accentColor
              );
              const imgSrc = failedImages[card.id] ? fallbackSrc : card.imageUrl;

              return (
                <motion.button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveCardId(card.id)}
                  onFocus={() => setActiveCardId(card.id)}
                  initial={
                    prefersReducedMotion
                      ? false
                      : {
                          opacity: 0,
                          y: 22,
                          rotate: card.restRotate,
                        }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : {
                          opacity: 1,
                          y: isSelected ? -8 : index === 1 ? -4 : 6,
                          scale: isSelected ? 1.03 : 0.96,
                          rotate: isSelected ? 0 : card.restRotate,
                        }
                  }
                  whileHover={
                    prefersReducedMotion
                      ? undefined
                      : { y: -10, scale: 1.03, rotate: 0 }
                  }
                  transition={{
                    type: "spring",
                    stiffness: 240,
                    damping: 22,
                    delay: prefersReducedMotion ? 0 : 0.08 + index * 0.06,
                  }}
                  aria-pressed={isSelected}
                  className={`apple-card overflow-hidden text-left transition-shadow cursor-pointer ${
                    isSelected ? "relative z-20 shadow-xl" : "relative z-10 shadow-sm"
                  } ${index === 0 ? "md:-mr-4" : index === 2 ? "md:-ml-4" : ""}`}
                >
                  <div
                    className="relative aspect-[16/10] w-full overflow-hidden"
                    style={{ background: card.accentColor }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- uses native onError fallback to inline SVG */}
                    <img
                      src={imgSrc}
                      alt={`${card.city}, ${card.country}`}
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [card.id]: true,
                        }))
                      }
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                    {/* Top scrim for clear Liquid Glass badge legibility */}
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-24"
                      style={{
                        background:
                          "linear-gradient(to bottom, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.34) 55%, transparent 100%)",
                      }}
                      aria-hidden="true"
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
                      style={{
                        background:
                          "linear-gradient(to top, rgba(0,0,0,0.84) 0%, rgba(0,0,0,0.44) 56%, transparent 100%)",
                      }}
                      aria-hidden="true"
                    />

                    <span className="glass--clear absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 font-semibold tabular-nums">
                      <Sparkles
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>{card.glassBadge}</span>
                    </span>

                    <div className="absolute inset-x-3.5 bottom-3 text-white">
                      <div className="t-title-3 font-bold leading-tight">
                        {card.city}
                      </div>
                      <div className="t-caption-1 text-white/85">
                        {card.country}
                      </div>
                    </div>
                  </div>

                  {/* Content Layer Body (Opaque --bg-cell, NEVER Liquid Glass) */}
                  <div className="p-3.5 space-y-1.5">
                    <p className="t-footnote font-medium line-clamp-1">
                      {card.tagline}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="t-subhead font-bold tabular-nums">
                        {card.priceLabel}
                      </span>
                      <span className="t-caption-1 t-secondary tabular-nums">
                        {card.metaLabel}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Below-the-fold 3-Pillar Apple Bento Grid */}
        <section
          id="how-it-works"
          aria-label="Core capabilities"
          className="mt-14 sm:mt-16 grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          <div id="live-data" className="apple-card p-5 space-y-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-[12px]"
              style={{
                background: "var(--fill-2)",
                color: "var(--accent-text)",
              }}
            >
              <Plane className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <h2 className="t-headline">Live Fares &amp; Direct Listings</h2>
            <p className="t-subhead t-secondary leading-relaxed">
              Every card pairs verified round-trip flight schedules with exact
              Airbnb &amp; hotel listings, real nightly rates, and direct
              partner booking links.
            </p>
          </div>

          <div className="apple-card p-5 space-y-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-[12px]"
              style={{
                background: "var(--fill-2)",
                color: "var(--green-text)",
              }}
            >
              <KeyRound className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <h2 className="t-headline">Bring Your Own API Keys</h2>
            <p className="t-subhead t-secondary leading-relaxed">
              Plug in your own Gemini 3.5, DeepSeek, SerpApi, SearchApi, or
              Apify keys directly inside Drift. Keys stay local to your browser
              session.
            </p>
          </div>

          <div className="apple-card p-5 space-y-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-[12px]"
              style={{
                background: "var(--fill-2)",
                color: "var(--orange-text)",
              }}
            >
              <SlidersHorizontal
                className="h-5 w-5"
                strokeWidth={2}
                aria-hidden="true"
              />
            </div>
            <h2 className="t-headline">Adaptive Taste Engine</h2>
            <p className="t-subhead t-secondary leading-relaxed">
              Swipe right to save and left to pass. Drift continuously tunes
              your climate, pace, stay style, and budget split while honoring
              your hard limits.
            </p>
          </div>
        </section>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 px-1 t-caption-1 t-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Drift · Budget-first travel curation</span>
          </span>
          <span>Google Identity verification · BYOK privacy</span>
        </footer>
      </main>
    </div>
  );
}

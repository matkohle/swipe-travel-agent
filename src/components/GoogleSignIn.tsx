"use client";

import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  X,
} from "lucide-react";
import { rememberSignInStarted } from "@/lib/preferences/useTravelApp";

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

export interface GoogleSignInProps {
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

/** Optional sign-in. Google's script is only loaded while this is on screen. */
export function GoogleSignIn({
  googleOAuthServerReady,
  serverGoogleClientId,
  callbackUrl,
  customGoogleClientId,
  onSetCustomGoogleClientId,
  authError,
  onClearAuthError,
  onSignInWithGoogleCredential,
}: GoogleSignInProps) {
  const headingId = useId();
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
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

  // Dynamically load Google Identity Services script only when server OAuth redirect is unavailable
  useEffect(() => {
    if (googleOAuthServerReady || !effectiveGoogleClientId) {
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
  }, [
    googleOAuthServerReady,
    effectiveGoogleClientId,
    onSignInWithGoogleCredential,
  ]);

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

  return (
    <section aria-labelledby={headingId} className="apple-card p-4 sm:p-5">
      <h2 id={headingId} className="t-headline">
        Sign in with Google
      </h2>
      <p className="t-footnote t-secondary mt-0.5 mb-4">
        Only needed for live prices, AI trip ideas and live stopover search. Your
        trips stay in this browser either way.
      </p>

      {authError && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-2.5 rounded-[var(--radius-sm)] px-3.5 py-2.5"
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
            className="flex h-[44px] w-[44px] -my-2 -mr-2 shrink-0 items-center justify-center rounded-[var(--radius-sm)] cursor-pointer"
            style={{ color: "var(--label-2)" }}
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      {googleOAuthServerReady ? (
        <div className="space-y-3">
          <a
            href="/api/auth/google"
            onClick={rememberSignInStarted}
            className="apple-btn apple-btn--prominent w-full no-underline"
          >
            <GoogleColorG />
            <span>Continue with Google</span>
          </a>
        </div>
      ) : effectiveGoogleClientId ? (
        <div className="space-y-3">
          {/* Official Google Identity Services Button */}
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] px-3 py-3" style={{ background: "var(--bg-grouped)" }}>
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
          <p className="t-footnote">
            Google sign-in is not set up on this server. You can switch it on for
            this browser with your own Google Web Client ID.
          </p>
          <button
            type="button"
            onClick={() => setIsSetupDrawerOpen((prev) => !prev)}
            aria-expanded={isSetupDrawerOpen}
            className="apple-btn apple-btn--tinted w-full"
          >
            {isSetupDrawerOpen ? "Close" : "Set up sign-in"}
          </button>
        </div>
      )}

      {/* Guided Setup Drawer for Google OAuth Web Client ID */}
      {isSetupDrawerOpen && !serverGoogleClientId && (
        <div
          className="mt-4 pt-4 space-y-3.5"
          style={{ borderTop: "1px solid var(--separator)" }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="t-subhead font-semibold">
                Set up Google sign-in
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
                Client ID below.
              </li>
            </ol>
          </div>

          {/* 1-Click Copy Origin */}
          <div
            className="rounded-[var(--radius-sm)] p-3 space-y-2"
            style={{ background: "var(--bg-grouped)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="t-caption-2 font-semibold t-secondary">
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
              style={{ borderTop: "1px solid var(--separator)" }}
            >
              <div className="min-w-0">
                <div className="t-caption-2 font-semibold t-secondary">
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
                className="w-full min-h-[44px] rounded-[var(--radius-sm)] px-3 t-footnote outline-none"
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
    </section>
  );
}

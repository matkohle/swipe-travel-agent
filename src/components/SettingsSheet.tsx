"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  ChevronRight,
  Cpu,
  KeyRound,
  LogOut,
  Monitor,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import {
  AIProviderChoice,
  GoogleUserSession,
  ProviderStatus,
  UserApiKeys,
} from "@/types/travel";

type ThemePreference = "system" | "light" | "dark";

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  user: GoogleUserSession;
  onSignOut: () => void;
  onOpenKeys: () => void;
  apiKeys: UserApiKeys;
  providerStatus: ProviderStatus | null;
  selectedProvider: AIProviderChoice;
  onSelectProvider: (choice: AIProviderChoice) => void;
  isOfflineDemo: boolean;
  onToggleOfflineDemo: (enabled: boolean) => void;
}

const PROVIDER_LABELS: Record<"gemini" | "deepseek", string> = {
  gemini: "Gemini",
  deepseek: "DeepSeek",
};

function getInitials(user: GoogleUserSession): string {
  const parts = user.name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return (user.name[0] || user.email[0] || "D").toUpperCase();
}

export function SettingsSheet({
  isOpen,
  onClose,
  user,
  onSignOut,
  onOpenKeys,
  apiKeys,
  providerStatus,
  selectedProvider,
  onSelectProvider,
  isOfflineDemo,
  onToggleOfflineDemo,
}: SettingsSheetProps) {
  const titleId = useId();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    if (typeof document === "undefined") return "system";
    const current = document.documentElement.getAttribute("data-theme");
    return current === "light" || current === "dark" ? current : "system";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (themePref === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", themePref);
    }
  }, [themePref]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const availableProviders = useMemo(() => {
    const set = new Set<"gemini" | "deepseek">(
      providerStatus?.configured ?? []
    );
    if (apiKeys.geminiApiKey?.trim()) set.add("gemini");
    if (apiKeys.deepseekApiKey?.trim()) set.add("deepseek");
    return Array.from(set);
  }, [providerStatus?.configured, apiKeys.geminiApiKey, apiKeys.deepseekApiKey]);

  if (!isOpen) return null;

  const hasConfiguredProviders = availableProviders.length > 0;
  const activeProviderChoice: AIProviderChoice =
    selectedProvider === "auto" ||
    availableProviders.includes(selectedProvider)
      ? selectedProvider
      : "auto";

  const providerOptions: Array<{ value: AIProviderChoice; label: string }> =
    hasConfiguredProviders
      ? [
          { value: "auto", label: "Auto" },
          ...availableProviders.map((prov) => ({
            value: prov as AIProviderChoice,
            label: PROVIDER_LABELS[prov],
          })),
        ]
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet */}
      <div
        className="relative z-10 flex w-full max-w-[540px] max-h-[90dvh] flex-col rounded-t-[24px] sm:rounded-[24px] overflow-hidden shadow-2xl"
        style={{
          background: "var(--bg-grouped)",
          color: "var(--label)",
          transition: "transform 0.35s var(--ease-sheet)",
        }}
      >
        <div
          className="shrink-0 px-4 pt-2.5 pb-3"
          style={{
            background: "var(--bg-cell)",
            borderBottom: "0.5px solid var(--separator)",
          }}
        >
          <div className="sheet-grabber sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="t-headline">
              Settings
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="flex h-[44px] w-[44px] items-center justify-center rounded-full cursor-pointer"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            >
              <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto px-4 py-5 space-y-5"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)",
          }}
        >
          {/* Signed-in Google Account Card */}
          <section aria-labelledby={`${titleId}-account`}>
            <h3
              id={`${titleId}-account`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Google Account
            </h3>
            <div className="apple-card p-4 space-y-3">
              <div className="flex items-center gap-3">
                {user.picture && !avatarFailed ? (
                  /* eslint-disable-next-line @next/next/no-img-element -- external Google avatar with fallback */
                  <img
                    src={user.picture}
                    alt={user.name}
                    onError={() => setAvatarFailed(true)}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full t-headline font-bold"
                    style={{
                      background: "var(--accent-fill)",
                      color: "#ffffff",
                    }}
                    aria-hidden="true"
                  >
                    {getInitials(user)}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <div className="t-headline truncate">{user.name}</div>
                  <div className="t-footnote t-secondary truncate">
                    {user.email}
                  </div>
                  <div
                    className="mt-0.5 inline-flex items-center gap-1 t-caption-2 font-semibold"
                    style={{ color: "var(--green-text)" }}
                  >
                    <ShieldCheck
                      className="h-3.5 w-3.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>Google Mail verified</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenKeys();
                  }}
                  className="apple-btn apple-btn--tinted justify-between"
                  style={{ padding: "0 14px" }}
                >
                  <span className="inline-flex items-center gap-2">
                    <KeyRound
                      className="h-4 w-4"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>Manage API Keys</span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 t-secondary"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="apple-btn apple-btn--tinted"
                  style={{ color: "var(--red-text)", padding: "0 14px" }}
                >
                  <LogOut
                    className="h-4 w-4"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </section>

          {/* AI Provider Section */}
          <section aria-labelledby={`${titleId}-ai`}>
            <h3
              id={`${titleId}-ai`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              AI Curation Engine
            </h3>
            <div className="apple-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Cpu
                    className="h-5 w-5 shrink-0"
                    style={{ color: "var(--accent-text)" }}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="t-subhead font-semibold">
                      Model Provider
                    </div>
                    <div className="t-caption-1 t-secondary">
                      {hasConfiguredProviders
                        ? `Live grounding active${
                            providerStatus?.hasTavily
                              ? " (Tavily + native search)"
                              : ""
                          }`
                        : "Local curated fallback active"}
                    </div>
                  </div>
                </div>
                {!hasConfiguredProviders && (
                  <span
                    className="rounded-full px-2.5 py-1 t-caption-1 font-semibold shrink-0"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--orange-text)",
                    }}
                  >
                    Preview / Demo
                  </span>
                )}
              </div>

              {hasConfiguredProviders ? (
                <div
                  className="apple-segmented w-full flex"
                  role="group"
                  aria-label="Select AI provider"
                >
                  {providerOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={activeProviderChoice === option.value}
                      onClick={() => onSelectProvider(option.value)}
                      className="apple-segmented-btn flex-1"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p
                  className="t-footnote rounded-[12px] p-3 t-secondary"
                  style={{ background: "var(--bg-grouped)" }}
                >
                  Add your own Gemini or DeepSeek API key in{" "}
                  <strong style={{ color: "var(--label)" }}>Keys Vault</strong>{" "}
                  to unlock live AI curation.
                </p>
              )}
            </div>
          </section>

          {/* Offline Expo Mode Section */}
          <section aria-labelledby={`${titleId}-expo`}>
            <h3
              id={`${titleId}-expo`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Demo &amp; Reliability
            </h3>
            <div className="apple-card p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5 min-w-0">
                <WifiOff
                  className="h-5 w-5 shrink-0 mt-0.5"
                  style={{
                    color: isOfflineDemo
                      ? "var(--orange-text)"
                      : "var(--label-2)",
                  }}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="t-subhead font-semibold">
                    Offline Expo Mode
                  </div>
                  <div className="t-caption-1 t-secondary mt-0.5">
                    Use instant local curated itineraries with zero network or
                    API latency.
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isOfflineDemo}
                aria-label="Offline Expo Mode"
                onClick={() => onToggleOfflineDemo(!isOfflineDemo)}
                className="apple-switch"
              />
            </div>
          </section>

          {/* Appearance Section */}
          <section aria-labelledby={`${titleId}-appearance`}>
            <h3
              id={`${titleId}-appearance`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Appearance Preview
            </h3>
            <div className="apple-card p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Monitor
                  className="h-5 w-5 shrink-0 t-secondary"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <div>
                  <div className="t-subhead font-semibold">Color Scheme</div>
                  <div className="t-caption-1 t-secondary">
                    Defaults to your device appearance
                  </div>
                </div>
              </div>

              <div
                className="apple-segmented w-full flex"
                role="group"
                aria-label="Appearance mode"
              >
                {(
                  [
                    { value: "system", label: "System" },
                    { value: "light", label: "Light" },
                    { value: "dark", label: "Dark" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={themePref === item.value}
                    onClick={() => setThemePref(item.value)}
                    className="apple-segmented-btn flex-1"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Install on iPhone (Safari) Guide */}
          <section aria-labelledby={`${titleId}-install`}>
            <h3
              id={`${titleId}-install`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Install on iPhone (Safari)
            </h3>
            <div className="apple-card p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Smartphone
                  className="h-5 w-5 shrink-0"
                  style={{ color: "var(--accent-text)" }}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <div className="t-subhead font-semibold">
                  Run Drift as a Home Screen App
                </div>
              </div>

              <ol className="space-y-2 t-footnote t-secondary">
                <li className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full t-caption-2 font-bold"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  >
                    1
                  </span>
                  <span>
                    Open this page in{" "}
                    <strong style={{ color: "var(--label)" }}>Safari</strong> on
                    iPhone or iPad.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full t-caption-2 font-bold"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  >
                    2
                  </span>
                  <span className="inline-flex items-center gap-1 flex-wrap">
                    Tap the{" "}
                    <Share
                      className="inline h-4 w-4"
                      style={{ color: "var(--accent-text)" }}
                      strokeWidth={2}
                      aria-hidden="true"
                    />{" "}
                    <strong style={{ color: "var(--label)" }}>Share</strong>{" "}
                    button in Safari&apos;s bar.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full t-caption-2 font-bold"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  >
                    3
                  </span>
                  <span className="inline-flex items-center gap-1 flex-wrap">
                    Choose{" "}
                    <PlusSquare
                      className="inline h-4 w-4"
                      style={{ color: "var(--accent-text)" }}
                      strokeWidth={2}
                      aria-hidden="true"
                    />{" "}
                    <strong style={{ color: "var(--label)" }}>
                      Add to Home Screen
                    </strong>{" "}
                    for full-screen standalone mode.
                  </span>
                </li>
              </ol>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

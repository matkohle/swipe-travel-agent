"use client";

import React, { useId, useMemo, useState } from "react";
import {
  Cpu,
  Globe2,
  KeyRound,
  LogOut,
  Monitor,
  PlusSquare,
  Share,
  SlidersHorizontal,
  Smartphone,
  WifiOff,
} from "lucide-react";
import type { KeySync } from "@/components/KeySyncSwitch";
import {
  AIProviderChoice,
  GoogleUserSession,
  ItineraryDiagnostics,
  KeyTestProvider,
  KeyTestResponse,
  LearnedTasteProfile,
  ProviderStatus,
  UserApiKeys,
} from "@/types/travel";
import type { TasteInsights } from "@/lib/preferences/engine";
import type { ProfileSection } from "@/lib/preferences/useTravelApp";
import { TasteProfileView } from "@/components/TasteProfileView";
import { useIsWide } from "@/lib/browser/useIsWide";
import { DeleteAccountSection } from "@/components/DeleteAccountSection";
import { BeenThereView } from "@/components/BeenThereView";
import { KeyVaultView } from "@/components/KeyVaultView";
import type { BeenThere } from "@/lib/preferences/storage";
import { rememberTheme } from "@/lib/preferences/theme";

type ThemePreference = "system" | "light" | "dark";

const PROVIDER_LABELS: Record<"gemini" | "deepseek", string> = {
  gemini: "Gemini",
  deepseek: "DeepSeek",
};

interface ProfileViewProps {
  user: GoogleUserSession;
  activeSection: ProfileSection;
  onSelectSection: (section: ProfileSection) => void;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<boolean>;
  beenThere: BeenThere;
  onToggleCountry: (code: string) => void;
  onSetOnlyNew: (onlyNew: boolean) => void;
  tasteProfile: LearnedTasteProfile;
  tasteInsights: TasteInsights;
  savedCount: number;
  onResetTaste: () => void;
  apiKeys: UserApiKeys;
  providerStatus: ProviderStatus | null;
  selectedProvider: AIProviderChoice;
  diagnostics: ItineraryDiagnostics | null;
  hasAnyAiKey: boolean;
  hasLiveTravelEngine: boolean;
  onSelectProvider: (choice: AIProviderChoice) => void;
  onSaveApiKeys: (next: UserApiKeys) => void;
  onClearApiKeys: () => void;
  keySync: KeySync;
  onTestApiKey: (
    provider: KeyTestProvider,
    apiKey: string,
    model?: string
  ) => Promise<KeyTestResponse>;
  onRefreshTrips: (
    overrideKeys?: UserApiKeys,
    overrideProvider?: AIProviderChoice
  ) => Promise<void>;
  onGoToSearch: () => void;
  isOfflineDemo: boolean;
  onToggleOfflineDemo: (enabled: boolean) => void;
}

function getInitials(user: GoogleUserSession): string {
  const parts = user.name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return (user.name[0] || user.email[0] || "D").toUpperCase();
}

export function ProfileView({
  user,
  activeSection,
  onSelectSection,
  onSignOut,
  onDeleteAccount,
  beenThere,
  onToggleCountry,
  onSetOnlyNew,
  tasteProfile,
  tasteInsights,
  savedCount,
  onResetTaste,
  apiKeys,
  providerStatus,
  selectedProvider,
  diagnostics,
  hasAnyAiKey,
  hasLiveTravelEngine,
  onSelectProvider,
  onSaveApiKeys,
  onClearApiKeys,
  keySync,
  onTestApiKey,
  onRefreshTrips,
  onGoToSearch,
  isOfflineDemo,
  onToggleOfflineDemo,
}: ProfileViewProps) {
  const sectionId = useId();
  const isWide = useIsWide();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    if (typeof document === "undefined") return "system";
    const current = document.documentElement.getAttribute("data-theme");
    return current === "light" || current === "dark" ? current : "system";
  });

  const handleThemeChange = (nextTheme: ThemePreference) => {
    setThemePref(nextTheme);
    rememberTheme(nextTheme);
    const root = document.documentElement;
    if (nextTheme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", nextTheme);
    }
  };

  const availableProviders = useMemo(() => {
    const set = new Set<"gemini" | "deepseek">(
      providerStatus?.configured ?? []
    );
    if (apiKeys.geminiApiKey?.trim()) set.add("gemini");
    if (apiKeys.deepseekApiKey?.trim()) set.add("deepseek");
    return Array.from(set);
  }, [providerStatus?.configured, apiKeys.geminiApiKey, apiKeys.deepseekApiKey]);

  const activeProviderChoice: AIProviderChoice =
    selectedProvider === "auto" ||
    availableProviders.includes(selectedProvider)
      ? selectedProvider
      : "auto";

  const providerOptions: Array<{ value: AIProviderChoice; label: string }> =
    availableProviders.length > 0
      ? [
          { value: "auto", label: "Auto" },
          ...availableProviders.map((prov) => ({
            value: prov as AIProviderChoice,
            label: PROVIDER_LABELS[prov],
          })),
        ]
      : [];

  return (
    <section aria-label="Profile" className="space-y-5">
      <header className="px-1">
        <h1 className="t-large-title tracking-tight">Profile</h1>
        <p className="t-subhead t-secondary mt-0.5">
          Your taste, the countries you know, your keys and settings.
        </p>
      </header>

      <div className="space-y-5 min-[1080px]:grid min-[1080px]:grid-cols-[300px_minmax(0,1fr)] min-[1080px]:items-start min-[1080px]:gap-6 min-[1080px]:space-y-0">
      <div className="space-y-5 min-[1080px]:sticky min-[1080px]:top-[88px] min-[1080px]:space-y-4">
      {/* Google Account Header Card */}
      <div className="apple-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.picture && !avatarFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element -- external Google avatar with initials fallback */
            <img
              src={user.picture}
              alt={user.name}
              onError={() => setAvatarFailed(true)}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-full object-cover shrink-0"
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
          <div className="min-w-0">
            <h2 className="t-headline truncate">{user.name}</h2>
            <p className="t-footnote t-secondary truncate">{user.email}</p>
            <p className="t-caption-1 t-secondary mt-0.5 tabular-nums">
              {tasteProfile.totalSwipes} {tasteProfile.totalSwipes === 1 ? "swipe" : "swipes"} ·{" "}
              {savedCount} saved {savedCount === 1 ? "trip" : "trips"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="apple-btn apple-btn--tinted text-[0.9375rem] shrink-0"
          style={{ padding: "0 14px", color: "var(--red-text)" }}
        >
          <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>

      {/* Section Switcher: Taste | API Keys | Settings */}
      <div
        className="apple-segmented w-full min-[1080px]:flex-col min-[1080px]:rounded-[var(--radius-xl)] min-[1080px]:p-1.5"
        role="tablist"
        aria-orientation={isWide ? "vertical" : "horizontal"}
        aria-label="Profile sections"
      >
        {(
          [
            {
              id: "taste",
              label: "Taste",
              icon: SlidersHorizontal,
            },
            {
              id: "been-there",
              label: "Been there",
              icon: Globe2,
            },
            {
              id: "keys",
              label: "Keys",
              icon: KeyRound,
            },
            {
              id: "settings",
              label: "Settings",
              icon: Monitor,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection(item.id)}
              className="apple-segmented-btn flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap max-[520px]:px-1 max-[520px]:text-[0.8125rem] min-[1080px]:min-h-[44px] min-[1080px]:justify-start min-[1080px]:gap-2.5"
            >
              <Icon className="h-4 w-4 shrink-0 max-[520px]:hidden" strokeWidth={2} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      </div>

      {/* Active Section Content */}
      <div className="min-w-0">
      {activeSection === "taste" && (
        <TasteProfileView
          tasteProfile={tasteProfile}
          tasteInsights={tasteInsights}
          onResetTaste={onResetTaste}
        />
      )}

      {activeSection === "been-there" && (
        <BeenThereView
          beenThere={beenThere}
          onToggle={onToggleCountry}
          onSetOnlyNew={onSetOnlyNew}
        />
      )}

      {activeSection === "keys" && (
        <KeyVaultView
          accountEmail={user.email}
          apiKeys={apiKeys}
          providerStatus={providerStatus}
          selectedProvider={selectedProvider}
          diagnostics={diagnostics}
          hasAnyAiKey={hasAnyAiKey}
          hasLiveTravelEngine={hasLiveTravelEngine}
          onSelectProvider={onSelectProvider}
          onSaveApiKeys={onSaveApiKeys}
          onClearApiKeys={onClearApiKeys}
          keySync={keySync}
          onTestApiKey={onTestApiKey}
          onRefreshTrips={onRefreshTrips}
          onGoToDeck={onGoToSearch}
        />
      )}

      {activeSection === "settings" && (
        <div className="space-y-4 min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:items-start min-[1080px]:gap-5 min-[1080px]:space-y-0">
          {providerOptions.length > 0 && (
            <section aria-labelledby={`${sectionId}-ai-provider`}>
              <h3
                id={`${sectionId}-ai-provider`}
                className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
              >
                AI Provider
              </h3>
              <div className="apple-card p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Cpu
                    className="h-4.5 w-4.5"
                    style={{ color: "var(--accent-text)" }}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="t-subhead font-semibold">
                    Active Search &amp; Match Brain
                  </span>
                </div>
                <div
                  className="apple-segmented w-full"
                  role="radiogroup"
                  aria-label="AI Provider"
                >
                  {providerOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={activeProviderChoice === opt.value}
                      onClick={() =>
                        onSelectProvider(opt.value)
                      }
                      className="apple-segmented-btn flex-1"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          <section aria-labelledby={`${sectionId}-demo`}>
            <h3
              id={`${sectionId}-demo`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Without internet
            </h3>
            <div className="apple-card p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <WifiOff
                  className="h-4.5 w-4.5 shrink-0"
                  style={{ color: "var(--accent-text)" }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <div>
                  <div className="t-subhead font-semibold">
                    Only Drift&apos;s own list
                  </div>
                  <p className="t-caption-1 t-secondary">
                    Search the built-in places with estimated prices and ask no
                    other service.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isOfflineDemo}
                aria-label="Only use Drift's own list"
                onClick={() => onToggleOfflineDemo(!isOfflineDemo)}
                className="relative inline-flex h-[32px] w-[52px] shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer"
                style={{
                  background: isOfflineDemo
                    ? "var(--green)"
                    : "var(--fill-2)",
                }}
              >
                <span
                  className="inline-block h-[28px] w-[28px] rounded-full bg-white shadow transition-transform"
                  style={{
                    transform: isOfflineDemo
                      ? "translateX(20px)"
                      : "translateX(0px)",
                  }}
                />
              </button>
            </div>
          </section>

          <section aria-labelledby={`${sectionId}-appearance`}>
            <h3
              id={`${sectionId}-appearance`}
              className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
            >
              Appearance
            </h3>
            <div className="apple-card p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Monitor
                  className="h-4.5 w-4.5"
                  style={{ color: "var(--accent-text)" }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="t-subhead font-semibold">Color Mode</span>
              </div>
              <div
                className="apple-segmented w-full"
                role="radiogroup"
                aria-label="Color appearance"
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
                    role="radio"
                    aria-checked={themePref === item.value}
                    onClick={() => handleThemeChange(item.value)}
                    className="apple-segmented-btn flex-1"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section aria-labelledby={`${sectionId}-install`}>
            <h3
              id={`${sectionId}-install`}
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

          <DeleteAccountSection
            email={user.email}
            onDelete={onDeleteAccount}
          />

          <p className="px-3 flex gap-4 t-footnote">
            <a className="underline" href="/privacy">
              Privacy
            </a>
            <a className="underline" href="/terms">
              Terms
            </a>
            <a className="underline" href="/photos">
              Photo credits
            </a>
          </p>
        </div>
      )}
      </div>
      </div>
    </section>
  );
}

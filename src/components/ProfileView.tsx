"use client";

import Link from "next/link";
import React, { useId, useState } from "react";
import {
  Globe,
  KeyRound,
  LogOut,
  Monitor,
  PlusSquare,
  Share,
  SlidersHorizontal,
  Smartphone,
  User,
} from "lucide-react";
import type {
  GoogleUserSession,
  LearnedTasteProfile,
} from "@/types/travel";
import type { TasteInsights } from "@/lib/preferences/engine";
import type { ProfileSection } from "@/lib/preferences/useTravelApp";
import { TasteProfileView } from "@/components/TasteProfileView";
import { BeenThereView } from "@/components/BeenThereView";
import type { BeenThere } from "@/lib/preferences/storage";
import { rememberTheme, type ThemePreference } from "@/lib/preferences/theme";
import { DeleteAccountSection } from "@/components/DeleteAccountSection";
import {
  AdvancedSection,
  type AdvancedSectionProps,
} from "@/components/AdvancedSection";

interface ProfileViewProps {
  /** Null for a visitor without an account. */
  user: GoogleUserSession | null;
  activeSection: ProfileSection;
  onSelectSection: (section: ProfileSection) => void;
  onSignOut: () => void;
  onDeleteData: () => Promise<boolean>;
  tasteProfile: LearnedTasteProfile;
  tasteInsights: TasteInsights;
  savedCount: number;
  beenThere: BeenThere;
  onToggleCountry: (code: string) => void;
  onSetOnlyNew: (onlyNew: boolean) => void;
  onResetTaste: () => void;
  advanced: Omit<AdvancedSectionProps, "user">;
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
  onDeleteData,
  tasteProfile,
  tasteInsights,
  savedCount,
  beenThere,
  onToggleCountry,
  onSetOnlyNew,
  onResetTaste,
  advanced,
}: ProfileViewProps) {
  const sectionId = useId();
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

  return (
    <section aria-label="Profile" className="max-w-[720px] space-y-5">
      <header>
        <h1 className="t-poster">Profile</h1>
      </header>

      {/* Who is here: an account, or just this browser */}
      <div className="apple-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user?.picture && !avatarFailed ? (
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
              {user ? (
                getInitials(user)
              ) : (
                <User className="h-6 w-6" strokeWidth={2} />
              )}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="t-headline truncate">
              {user ? user.name : "Saved in this browser"}
            </h2>
            <p
              className={`t-footnote t-secondary ${user ? "truncate" : ""}`}
            >
              {user ? user.email : "No account needed."}
            </p>
            <p className="t-caption-1 t-secondary mt-0.5 tabular-nums">
              {savedCount} saved {savedCount === 1 ? "trip" : "trips"}
            </p>
          </div>
        </div>

        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="apple-btn apple-btn--tinted text-[0.9375rem] shrink-0"
            style={{ padding: "0 14px", color: "var(--red-text)" }}
          >
            <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        )}
        {user && advanced.hasSession && advanced.signIn.authError && (
          <p
            role="alert"
            className="w-full t-footnote font-medium"
            style={{ color: "var(--red-text)" }}
          >
            {advanced.signIn.authError}
          </p>
        )}
      </div>

      {/* Section Switcher */}
      <div
        className="apple-segmented w-full"
        role="tablist"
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
              icon: Globe,
            },
            {
              id: "settings",
              label: "Settings",
              icon: Monitor,
            },
            {
              id: "advanced",
              label: "Advanced",
              icon: KeyRound,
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
              className="apple-segmented-btn flex-auto inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Icon className="hidden h-4 w-4 shrink-0 min-[480px]:block" strokeWidth={2} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Section Content */}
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

      {activeSection === "advanced" && (
        <AdvancedSection user={user} {...advanced} />
      )}

      {activeSection === "settings" && (
        <div className="space-y-4">
          <section aria-labelledby={`${sectionId}-appearance`}>
            <h3
              id={`${sectionId}-appearance`}
              className="px-3 pb-1.5 t-footnote font-semibold t-secondary"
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
              className="px-3 pb-1.5 t-footnote font-semibold t-secondary"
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
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] t-caption-2 font-bold"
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
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] t-caption-2 font-bold"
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
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] t-caption-2 font-bold"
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
            email={user?.email ?? null}
            onDelete={onDeleteData}
          />
        </div>
      )}

      <p className="flex gap-5 border-t border-[var(--separator)] pt-1 t-subhead">
        <Link href="/privacy" className="flex min-h-[44px] items-center underline underline-offset-4">
          Privacy
        </Link>
        <Link href="/photos" className="flex min-h-[44px] items-center underline underline-offset-4">
          Photo credits
        </Link>
      </p>
    </section>
  );
}

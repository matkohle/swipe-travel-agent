"use client";

import React, { useEffect, useRef, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  Bookmark,
  ChevronRight,
  Compass,
  Info,
  KeyRound,
  LogOut,
  Settings,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import {
  GoogleUserSession,
  ItineraryDiagnostics,
  TripBrief,
  formatMoney,
} from "@/types/travel";
import { DriftLogo } from "@/components/DriftLogo";

export type AppTab = "discover" | "saved" | "taste" | "keys";

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  brief: TripBrief;
  savedCount: number;
  isOfflineDemo: boolean;
  apiNotice: string | null;
  diagnostics: ItineraryDiagnostics | null;
  hasLiveTravelEngine: boolean;
  hasAnyAiKey: boolean;
  providerLabel: string;
  user: GoogleUserSession;
  onOpenBriefEditor: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  onClearNotice?: () => void;
  children: React.ReactNode;
}

function formatCompactBriefPill(brief: TripBrief): string {
  const budget = formatMoney(brief.totalBudget, brief.currency);
  const days =
    brief.timeframeMode === "exact" && brief.startDate && brief.endDate
      ? Math.max(
          1,
          Math.round(
            (new Date(brief.endDate).getTime() -
              new Date(brief.startDate).getTime()) /
              86_400_000
          )
        )
      : brief.flexibleDays;
  return `${brief.originIata} · ${budget} · ${days}d`;
}

function getUserInitials(user: GoogleUserSession): string {
  const parts = user.name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return (user.name[0] || user.email[0] || "D").toUpperCase();
}

function formatLiveStatusPill(params: {
  isOfflineDemo: boolean;
  diagnostics: ItineraryDiagnostics | null;
  hasLiveTravelEngine: boolean;
  hasAnyAiKey: boolean;
  providerLabel: string;
}): { label: string; isLive: boolean; isWarning: boolean } {
  const {
    isOfflineDemo,
    diagnostics,
    hasLiveTravelEngine,
    hasAnyAiKey,
    providerLabel,
  } = params;

  if (isOfflineDemo) {
    return { label: "Offline Demo", isLive: false, isWarning: true };
  }

  const engine = diagnostics?.travelDataEngine?.trim();
  if (engine && engine.toLowerCase() !== "none" && engine.toLowerCase() !== "demo") {
    return { label: `Live · ${engine}`, isLive: true, isWarning: false };
  }

  const ai = diagnostics?.aiProvider?.trim();
  if (ai && !ai.toLowerCase().includes("demo")) {
    return { label: `Live · ${ai}`, isLive: true, isWarning: false };
  }

  if (hasLiveTravelEngine || hasAnyAiKey) {
    return {
      label: providerLabel === "Demo Mode" ? "Live Ready" : `Live · ${providerLabel}`,
      isLive: true,
      isWarning: false,
    };
  }

  return { label: "Add Keys", isLive: false, isWarning: false };
}

function UserAvatar({
  user,
  sizeClass = "h-8 w-8",
}: {
  user: GoogleUserSession;
  sizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (user.picture && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element -- external Google avatar with initials fallback */
      <img
        src={user.picture}
        alt={user.name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex items-center justify-center rounded-full t-caption-1 font-bold`}
      style={{
        background: "var(--accent-fill)",
        color: "#ffffff",
      }}
      aria-hidden="true"
    >
      {getUserInitials(user)}
    </span>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  brief,
  savedCount,
  isOfflineDemo,
  apiNotice,
  diagnostics,
  hasLiveTravelEngine,
  hasAnyAiKey,
  providerLabel,
  user,
  onOpenBriefEditor,
  onOpenSettings,
  onSignOut,
  onClearNotice,
  children,
}: AppShellProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const briefPill = formatCompactBriefPill(brief);
  const liveStatus = formatLiveStatusPill({
    isOfflineDemo,
    diagnostics,
    hasLiveTravelEngine,
    hasAnyAiKey,
    providerLabel,
  });

  useEffect(() => {
    if (!isAccountMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsAccountMenuOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setIsAccountMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isAccountMenuOpen]);

  const desktopNavItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: number;
  }> = [
    { id: "discover", label: "Discover", icon: Compass },
    {
      id: "saved",
      label: "Saved",
      icon: Bookmark,
      badge: savedCount > 0 ? savedCount : undefined,
    },
    { id: "taste", label: "Taste", icon: SlidersHorizontal },
    { id: "keys", label: "Keys", icon: KeyRound },
  ];

  const mobileNavItems = desktopNavItems.filter((item) => item.id !== "keys");

  // Build readable non-truncated status banner text
  let bannerText: string | null = null;
  let bannerActionTab: AppTab | "settings" | null = null;
  let bannerActionLabel = "Open Keys";

  if (isOfflineDemo) {
    bannerText =
      "Offline Demo Mode active — instant curated itineraries with partner booking links.";
    bannerActionTab = "settings";
    bannerActionLabel = "Settings";
  } else if (diagnostics?.warningDetail) {
    bannerText = diagnostics.warningDetail;
    bannerActionTab = "keys";
    bannerActionLabel = "Open Keys";
  } else if (diagnostics) {
    const parts: string[] = [];
    if (diagnostics.aiProvider) parts.push(diagnostics.aiProvider);
    if (
      diagnostics.travelDataEngine &&
      diagnostics.travelDataEngine.toLowerCase() !== "none"
    ) {
      parts.push(diagnostics.travelDataEngine);
    }
    const counts: string[] = [];
    if (diagnostics.livePriceCount > 0) {
      counts.push(
        `${diagnostics.livePriceCount} live ${
          diagnostics.livePriceCount === 1 ? "fare" : "fares"
        }`
      );
    }
    if (diagnostics.directListingCount > 0) {
      counts.push(
        `${diagnostics.directListingCount} direct ${
          diagnostics.directListingCount === 1 ? "listing" : "listings"
        }`
      );
    }
    bannerText =
      parts.length > 0
        ? `Live ${parts.join(" + ")}${
            counts.length > 0 ? ` · ${counts.join(" · ")}` : ""
          }`
        : apiNotice;
    bannerActionTab = "keys";
    bannerActionLabel = "Keys";
  } else if (apiNotice) {
    bannerText = apiNotice;
    bannerActionTab = "keys";
    bannerActionLabel = "Open Keys";
  }

  return (
    <div
      className="min-h-dvh w-full flex flex-col"
      style={{ background: "var(--bg-grouped)", color: "var(--label)" }}
    >
      {/* Top Floating Liquid Glass Navigation Bar */}
      <div
        className="sticky top-0 z-30 px-3 sm:px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)" }}
      >
        {/* Desktop Floating Glass Bar (>= 900px) */}
        <header
          className="glass-bar mx-auto hidden min-[900px]:flex max-w-[1060px] items-center justify-between gap-3 rounded-full px-3 py-1.5"
          aria-label="Primary navigation"
        >
          {/* Left: DriftLogo */}
          <button
            type="button"
            onClick={() => onSelectTab("discover")}
            className="flex min-h-[44px] items-center rounded-full px-1.5 text-left transition-opacity hover:opacity-90 cursor-pointer shrink-0"
            aria-label="Drift Discover home"
          >
            <DriftLogo size="sm" showWordmark />
          </button>

          {/* Center: Morphing Liquid Glass Segmented Dock */}
          <LayoutGroup id="desktop-glass-tabs">
            <nav
              className="flex items-center gap-1 rounded-full p-0.5"
              aria-label="Sections"
            >
              {desktopNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className="relative flex min-h-[44px] items-center gap-2 rounded-full px-4 t-subhead transition-colors cursor-pointer"
                    style={{
                      color: isActive ? "var(--label)" : "var(--label-2)",
                      fontWeight: isActive ? 600 : 500,
                    }}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktopGlassPill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 420, damping: 34 }
                        }
                        className="glass-pill-active absolute inset-0 rounded-full"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon
                        className="h-4 w-4 shrink-0"
                        strokeWidth={isActive ? 2.2 : 1.85}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className="tabular-nums inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none"
                          style={{
                            background: "var(--accent-fill)",
                            color: "#ffffff",
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          {/* Right: Brief Pill + Live Status Pill + Google Account Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenBriefEditor}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 t-footnote font-semibold tabular-nums transition-transform active:scale-[0.98] cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
              aria-label={`Edit trip brief: ${briefPill}`}
            >
              <Sparkles
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2.1}
                aria-hidden="true"
              />
              <span>{briefPill}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("keys")}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full px-3 t-caption-1 font-semibold transition-transform active:scale-[0.98] cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
              aria-label={`API status: ${liveStatus.label}. Open Keys Vault`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{
                  background: liveStatus.isWarning
                    ? "var(--orange)"
                    : liveStatus.isLive
                    ? "var(--green)"
                    : "var(--accent)",
                }}
                aria-hidden="true"
              />
              <span>{liveStatus.label}</span>
            </button>

            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                aria-expanded={isAccountMenuOpen}
                aria-haspopup="menu"
                aria-label={`Google account menu for ${user.name}`}
                className="flex h-[44px] w-[44px] items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
                style={{ background: "var(--fill-2)" }}
              >
                <UserAvatar user={user} sizeClass="h-8 w-8" />
              </button>

              {isAccountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account and settings"
                  className="glass absolute right-0 top-[52px] z-40 w-[272px] rounded-[22px] p-2 shadow-2xl"
                >
                  <div
                    className="flex items-center gap-2.5 rounded-[14px] px-3 py-2.5 mb-1"
                    style={{
                      background: "var(--bg-cell)",
                      border: "0.5px solid var(--separator)",
                    }}
                  >
                    <UserAvatar user={user} sizeClass="h-9 w-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="t-subhead font-semibold truncate">
                        {user.name}
                      </div>
                      <div className="t-caption-1 t-secondary truncate">
                        {user.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      onSelectTab("keys");
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
                    style={{ color: "var(--label)" }}
                  >
                    <span className="flex items-center gap-2.5">
                      <KeyRound
                        className="h-4 w-4 t-secondary"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>BYOK Keys Vault</span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 t-secondary"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
                    style={{ color: "var(--label)" }}
                  >
                    <span className="flex items-center gap-2.5">
                      <Settings
                        className="h-4 w-4 t-secondary"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Settings</span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 t-secondary"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    className="my-1"
                    style={{ borderTop: "0.5px solid var(--separator)" }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[12px] px-3 t-subhead font-semibold transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
                    style={{ color: "var(--red-text)" }}
                  >
                    <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Floating Top Liquid Glass Bar (< 900px) */}
        <header className="glass-bar mx-auto flex min-[900px]:hidden items-center justify-between gap-2 rounded-full px-2 py-1.5">
          <button
            type="button"
            onClick={onOpenBriefEditor}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-full px-3 text-left transition-transform active:scale-[0.98] cursor-pointer"
            style={{
              background: "var(--fill-2)",
              color: "var(--label)",
            }}
            aria-label={`Edit trip brief: ${briefPill}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <DriftLogo size="sm" showWordmark={false} />
              <span className="t-footnote font-semibold tabular-nums truncate">
                {briefPill}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 t-secondary"
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("keys")}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 t-caption-1 font-semibold transition-transform active:scale-95 cursor-pointer"
            style={{
              background: "var(--fill-2)",
              color: "var(--label)",
            }}
            aria-label={`Status: ${liveStatus.label}. Open Keys`}
          >
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{
                background: liveStatus.isWarning
                  ? "var(--orange)"
                  : liveStatus.isLive
                  ? "var(--green)"
                  : "var(--accent)",
              }}
              aria-hidden="true"
            />
            <span>{liveStatus.isLive ? "Live" : isOfflineDemo ? "Demo" : "Keys"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
            style={{ background: "var(--fill-2)" }}
            aria-label={`Open account & settings for ${user.name}`}
          >
            <UserAvatar user={user} sizeClass="h-8 w-8" />
          </button>
        </header>
      </div>

      {/* Main Content Layer */}
      <main
        className="flex-1 w-full max-w-[820px] mx-auto px-4 pt-4 sm:px-6 min-[900px]:py-6"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom) + 104px)",
        }}
      >
        {/* Clean Non-Truncated Diagnostics / Notice Banner (Content layer, NOT Liquid Glass) */}
        {bannerText && (
          <div
            className="mb-4 rounded-[18px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              background: "var(--bg-cell)",
              border: "0.5px solid var(--separator)",
            }}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              {isOfflineDemo ? (
                <WifiOff
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: "var(--orange-text)" }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : (
                <Info
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{
                    color: diagnostics?.warningDetail
                      ? "var(--orange-text)"
                      : "var(--accent-text)",
                  }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              <p className="t-footnote leading-snug t-secondary">
                {bannerText}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-auto">
              {bannerActionTab && (
                <button
                  type="button"
                  onClick={() => {
                    if (bannerActionTab === "settings") {
                      onOpenSettings();
                    } else {
                      onSelectTab(bannerActionTab);
                    }
                  }}
                  className="min-h-[44px] rounded-[10px] px-3 t-footnote font-semibold transition-colors cursor-pointer"
                  style={{
                    background: "var(--fill-2)",
                    color: "var(--accent-text)",
                  }}
                >
                  {bannerActionLabel}
                </button>
              )}
              {apiNotice && onClearNotice && !diagnostics && !isOfflineDemo && (
                <button
                  type="button"
                  onClick={onClearNotice}
                  aria-label="Dismiss notice"
                  className="flex h-[44px] w-[44px] items-center justify-center rounded-full cursor-pointer"
                  style={{ color: "var(--label-2)" }}
                >
                  <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {children}
      </main>

      {/* Mobile Fixed Floating Bottom Liquid Glass Pill Tab Bar (< 900px) */}
      <LayoutGroup id="mobile-glass-tabs">
        <nav
          className="glass-bar fixed left-1/2 z-30 flex min-[900px]:hidden -translate-x-1/2 items-center justify-around gap-1 rounded-[30px] p-1.5"
          style={{
            bottom: "calc(env(safe-area-inset-bottom) + 10px)",
            width: "min(90vw, 330px)",
          }}
          aria-label="Main tabs"
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className="relative flex min-h-[48px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[24px] px-2 py-1 transition-colors cursor-pointer"
                style={{
                  color: isActive ? "var(--label)" : "var(--label-2)",
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileGlassPill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 34 }
                    }
                    className="glass-pill-active absolute inset-0 rounded-[24px]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center justify-center">
                  <Icon
                    className="h-[22px] w-[22px]"
                    strokeWidth={isActive ? 2.2 : 1.85}
                    aria-hidden="true"
                  />
                  {item.badge !== undefined && (
                    <span
                      className="tabular-nums absolute -top-1.5 -right-3 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none"
                      style={{
                        background: "var(--accent-fill)",
                        color: "#ffffff",
                      }}
                      aria-label={`${item.badge} saved`}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="relative z-10 t-caption-2 font-semibold leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </LayoutGroup>
    </div>
  );
}

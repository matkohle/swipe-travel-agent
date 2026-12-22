"use client";

import React from "react";
import {
  Bookmark,
  Compass,
  Settings,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  Info,
  ChevronRight,
} from "lucide-react";
import { TripBrief, formatMoney } from "@/types/travel";

export type AppTab = "discover" | "saved" | "taste";

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  brief: TripBrief;
  savedCount: number;
  isOfflineDemo: boolean;
  apiNotice: string | null;
  providerLabel: string;
  onOpenBriefEditor: () => void;
  onOpenSettings: () => void;
  children: React.ReactNode;
}

function formatBriefPill(brief: TripBrief): string {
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
  const guests = brief.travelers === 1 ? "1 guest" : `${brief.travelers} guests`;
  return `${brief.originIata} · ${budget} · ${days}d · ${guests}`;
}

function formatTimeframeSummary(brief: TripBrief): string {
  if (brief.timeframeMode === "exact" && brief.startDate && brief.endDate) {
    return `${brief.startDate} → ${brief.endDate}`;
  }
  return `${brief.flexibleDays} days · ${brief.flexibleWindow}`;
}

function DriftBrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] shadow-sm"
        style={{
          background:
            "linear-gradient(155deg, #0A84FF 0%, #0071EC 55%, #0055C4 100%)",
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" className="h-6 w-6">
          <circle
            cx="32"
            cy="32"
            r="20"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.34"
            strokeWidth="2.5"
          />
          <g transform="translate(32 32) rotate(40)">
            <polygon points="0,-16 6,0 -6,0" fill="#FFFFFF" />
            <polygon
              points="0,16 6,0 -6,0"
              fill="#FFFFFF"
              fillOpacity="0.46"
            />
            <circle cx="0" cy="0" r="2.2" fill="#0071EC" />
          </g>
        </svg>
      </div>
      <div className="min-w-0">
        <div
          className="t-headline leading-tight tracking-tight"
          style={{ color: "var(--label)" }}
        >
          Drift
        </div>
        <div className="t-caption-1 t-secondary truncate">
          Travel Discovery
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  brief,
  savedCount,
  isOfflineDemo,
  apiNotice,
  providerLabel,
  onOpenBriefEditor,
  onOpenSettings,
  children,
}: AppShellProps) {
  const summaryPill = formatBriefPill(brief);
  const timeframeSummary = formatTimeframeSummary(brief);

  const navItems: Array<{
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
  ];

  const statusMessage = isOfflineDemo
    ? "Offline Demo Mode · Instant curated itineraries"
    : apiNotice;

  return (
    <div
      className="min-h-dvh w-full"
      style={{ background: "var(--bg-grouped)", color: "var(--label)" }}
    >
      <div className="min-[900px]:grid min-[900px]:grid-cols-[272px_1fr] min-h-dvh">
        {/* Wide-viewport Left Liquid Glass Sidebar (>= 900px) */}
        <aside
          className="glass hidden min-[900px]:flex min-[900px]:flex-col min-[900px]:sticky min-[900px]:top-0 min-[900px]:h-dvh min-[900px]:z-20 border-r-[0.5px] border-t-0 border-l-0 border-b-0 px-4 py-5"
          style={{
            borderColor: "var(--separator)",
            borderRadius: 0,
          }}
          aria-label="Primary navigation"
        >
          <div className="px-2 pb-5">
            <DriftBrandMark />
          </div>

          <nav className="flex flex-col gap-1" aria-label="Sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left transition-colors cursor-pointer"
                  style={{
                    background: isActive ? "var(--fill-2)" : "transparent",
                    color: isActive ? "var(--accent-text)" : "var(--label)",
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  <span className="flex items-center gap-3 t-body">
                    <Icon
                      className="h-5 w-5 shrink-0"
                      strokeWidth={isActive ? 2.2 : 1.85}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className="t-caption-1 tabular-nums inline-flex min-w-[24px] items-center justify-center rounded-full px-2 py-0.5 font-semibold"
                      style={{
                        background: isActive
                          ? "var(--accent-fill)"
                          : "var(--fill-2)",
                        color: isActive ? "#ffffff" : "var(--label)",
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Interactive Trip Brief Summary Card inside sidebar */}
          <div
            className="mt-6 rounded-[18px] p-3.5"
            style={{
              background: "var(--bg-cell)",
              border: "0.5px solid var(--separator)",
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                Active Brief
              </span>
              <span
                className="t-caption-2 font-semibold px-2 py-0.5 rounded-full"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--accent-text)",
                }}
              >
                {brief.originIata}
              </span>
            </div>

            <div className="t-subhead font-semibold truncate">
              From {brief.originCity}
            </div>
            <div className="t-footnote t-secondary tabular-nums mt-0.5">
              {formatMoney(brief.totalBudget, brief.currency)} ·{" "}
              {brief.travelers === 1 ? "1 guest" : `${brief.travelers} guests`}
            </div>
            <div className="t-caption-1 t-secondary mt-0.5 truncate">
              {timeframeSummary}
            </div>

            <button
              type="button"
              onClick={onOpenBriefEditor}
              className="apple-btn apple-btn--tinted mt-3 w-full text-[0.9375rem]"
              style={{ minHeight: "44px", padding: "0 12px" }}
            >
              Edit Brief
            </button>
          </div>

          <div className="mt-auto pt-4 flex flex-col gap-3">
            {/* Keyboard shortcuts legend */}
            <div
              className="rounded-[14px] px-3 py-2.5"
              style={{
                background: "var(--bg-cell)",
                border: "0.5px solid var(--separator)",
              }}
            >
              <div className="t-caption-2 font-semibold uppercase tracking-wider t-secondary mb-1.5">
                Discover Shortcuts
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 t-caption-1 t-secondary">
                <span>
                  <kbd className="font-semibold" style={{ color: "var(--label)" }}>
                    ←
                  </kbd>{" "}
                  Pass
                </span>
                <span>
                  <kbd className="font-semibold" style={{ color: "var(--label)" }}>
                    →
                  </kbd>{" "}
                  Save
                </span>
                <span>
                  <kbd className="font-semibold" style={{ color: "var(--label)" }}>
                    ↑
                  </kbd>{" "}
                  Details
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 py-2 transition-colors cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
              aria-label="Open settings"
            >
              <span className="flex items-center gap-2.5 t-subhead font-medium">
                <Settings className="h-4.5 w-4.5" strokeWidth={1.85} aria-hidden="true" />
                <span>Settings</span>
              </span>
              <span className="t-caption-1 t-secondary truncate max-w-[96px]">
                {providerLabel}
              </span>
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-col min-h-dvh">
          {/* Narrow-viewport Sticky Top Liquid Glass Bar (< 900px) */}
          <header
            className="glass sticky top-0 z-20 flex min-[900px]:hidden items-center justify-between gap-2 border-b-[0.5px] border-t-0 border-l-0 border-r-0 px-3 pb-2.5"
            style={{
              paddingTop: "calc(env(safe-area-inset-top) + 8px)",
              borderColor: "var(--separator)",
              borderRadius: 0,
            }}
          >
            <button
              type="button"
              onClick={onOpenBriefEditor}
              className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-full px-3.5 py-1.5 text-left transition-transform active:scale-[0.98] cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
              aria-label={`Edit trip brief: ${summaryPill}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: "var(--accent-fill)",
                    color: "#ffffff",
                  }}
                  aria-hidden="true"
                >
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <span className="t-subhead font-semibold tabular-nums truncate">
                  {summaryPill}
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
              onClick={onOpenSettings}
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
              aria-label="Open settings"
            >
              <Settings className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
            </button>
          </header>

          {/* Main Content Layer */}
          <main
            className="flex-1 w-full max-w-[780px] mx-auto px-4 pt-4 min-[900px]:px-8 min-[900px]:py-6"
            style={{
              paddingBottom:
                "calc(env(safe-area-inset-bottom) + 98px)",
            }}
          >
            {/* Subtle Floating Status Notice Pill (1-tap jump to Settings) */}
            {statusMessage && (
              <div className="mb-3 flex justify-center">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="glass inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full px-4 py-1.5 text-left transition-transform active:scale-[0.98] cursor-pointer"
                  aria-label={`${statusMessage}. Open settings`}
                >
                  {isOfflineDemo ? (
                    <WifiOff
                      className="h-4 w-4 shrink-0"
                      style={{ color: "var(--orange-text)" }}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <Info
                      className="h-4 w-4 shrink-0"
                      style={{ color: "var(--accent-text)" }}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                  <span className="t-footnote font-medium truncate">
                    {statusMessage}
                  </span>
                  <span
                    className="t-footnote font-semibold shrink-0"
                    style={{ color: "var(--accent-text)" }}
                  >
                    Settings
                  </span>
                </button>
              </div>
            )}

            {children}
          </main>
        </div>
      </div>

      {/* Narrow-viewport Fixed Floating Bottom Liquid Glass Pill Tab Bar (< 900px) */}
      <nav
        className="glass fixed left-1/2 z-30 flex min-[900px]:hidden -translate-x-1/2 items-center justify-around gap-1 rounded-[28px] p-1"
        style={{
          bottom: "calc(env(safe-area-inset-bottom) + 8px)",
          width: "min(92vw, 360px)",
        }}
        aria-label="Main tabs"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? "page" : undefined}
              className="relative flex min-h-[48px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] px-2 py-1 transition-colors cursor-pointer"
              style={{
                background: isActive ? "var(--fill-2)" : "transparent",
                color: isActive ? "var(--accent-text)" : "var(--label-2)",
              }}
            >
              <span className="relative inline-flex items-center justify-center">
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
              <span className="t-caption-2 font-semibold leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

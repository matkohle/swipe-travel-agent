"use client";

import React from "react";
import { Compass, Heart, Info, Layers, Route, User, WifiOff, X } from "lucide-react";
import type { ItineraryDiagnostics } from "@/types/travel";
import type { AppTab } from "@/lib/preferences/useTravelApp";
import { TopBar, type NavId, type TopBarProps } from "@/components/TopBar";

export type { AppTab };

interface AppShellProps {
  bar: TopBarProps;
  /** "page" has a white ground. The others fill the whole window. */
  look?: "page" | "photo" | "map";
  /** Next to the account on wide screens. */
  barExtra?: React.ReactNode;
  apiNotice: string | null;
  diagnostics: ItineraryDiagnostics | null;
  onClearNotice?: () => void;
  children: React.ReactNode;
}

const TABS: Array<{
  id: NavId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "discover", label: "Discover", icon: Compass },
  { id: "search", label: "Swipe", icon: Layers },
  { id: "layover", label: "Layover", icon: Route },
  { id: "saved", label: "Saved", icon: Heart },
  { id: "profile", label: "Profile", icon: User },
];

/** What the last search has to say about itself, and where that can be changed. */
function bannerFor(
  isOfflineDemo: boolean,
  diagnostics: ItineraryDiagnostics | null,
  apiNotice: string | null
): { text: string; action: "keys" | "settings" } | null {
  if (isOfflineDemo) {
    return {
      text: "You see only Drift's own list with estimated prices.",
      action: "settings",
    };
  }
  if (diagnostics?.warningDetail) return { text: diagnostics.warningDetail, action: "keys" };
  if (apiNotice && (!diagnostics || diagnostics.livePriceCount === 0)) {
    return { text: apiNotice, action: "keys" };
  }
  return null;
}

export function AppShell({
  bar,
  look = "page",
  barExtra,
  apiNotice,
  diagnostics,
  onClearNotice,
  children,
}: AppShellProps) {
  const { active, onSelect, savedCount, isOfflineDemo, onOpenKeys, onOpenSettings } = bar;
  const banner = bannerFor(isOfflineDemo, diagnostics, apiNotice);
  const isFull = look !== "page";

  const bannerView = banner && (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-[18px] py-1.5 pl-4 pr-1.5 ${
        isFull ? "shadow-lg" : "mb-4"
      }`}
      style={{ background: "var(--bg-cell)", border: "1px solid var(--separator)" }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {isOfflineDemo ? (
          <WifiOff
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "var(--orange-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
        ) : (
          <Info
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{
              color: diagnostics?.warningDetail ? "var(--orange-text)" : "var(--accent-text)",
            }}
            strokeWidth={2}
            aria-hidden="true"
          />
        )}
        <p className="t-footnote leading-snug">{banner.text}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={banner.action === "settings" ? onOpenSettings : onOpenKeys}
          className="min-h-[44px] rounded-full px-3.5 t-footnote font-semibold cursor-pointer"
          style={{ color: "var(--accent-text)" }}
        >
          {banner.action === "settings" ? "Settings" : "Open Keys"}
        </button>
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
  );

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col"
      style={{ background: "var(--bg)", color: "var(--label)" }}
    >
      <div
        className={`hidden min-[900px]:block ${
          isFull ? "absolute inset-x-0 top-0 z-30" : "sticky top-0 z-30"
        }`}
      >
        <TopBar {...bar} look={look} extra={barExtra} />
      </div>

      {isFull ? (
        <main className="relative flex-1">
          {bannerView && (
            <div className="absolute left-1/2 top-[92px] z-20 w-[min(92vw,520px)] -translate-x-1/2">
              {bannerView}
            </div>
          )}
          {children}
        </main>
      ) : (
        <main
          className="mx-auto w-full max-w-[820px] flex-1 px-4 sm:px-6 min-[900px]:max-w-[1108px] min-[900px]:!pt-7 min-[1080px]:max-w-[1368px] min-[1700px]:max-w-[1608px]"
          style={{
            paddingTop: "calc(env(safe-area-inset-top) + 14px)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 96px)",
          }}
        >
          {bannerView}
          {children}
        </main>
      )}

      <nav
        aria-label="Main tabs"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around px-1 min-[900px]:hidden"
        style={{
          background: "var(--bg-cell)",
          borderTop: "1px solid var(--separator)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? "page" : undefined}
              className="relative flex min-h-[62px] flex-1 flex-col items-center justify-center gap-1 cursor-pointer"
              style={{ color: isActive ? "var(--accent-text)" : "var(--label-2)" }}
            >
              <span className="relative">
                <Icon className="h-6 w-6" strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                {id === "saved" && savedCount > 0 && (
                  <span
                    className="absolute -right-3 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none tabular-nums"
                    style={{ background: "var(--accent-fill)", color: "#ffffff" }}
                    aria-label={`${savedCount} saved`}
                  >
                    {savedCount}
                  </span>
                )}
              </span>
              <span className="t-caption-1 leading-none" style={{ fontWeight: isActive ? 700 : 500 }}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

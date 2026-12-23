"use client";

import React from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { Bookmark, GalleryVerticalEnd, User } from "lucide-react";
import type { AppTab } from "@/lib/preferences/useTravelApp";
import { DriftLogo } from "@/components/DriftLogo";

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  savedCount: number;
  /** Colours of the place on screen and of the one behind it. Without one the shell is plain paper. */
  room: { place: string; next: string } | null;
  /** From 0 to 1, how far the room has moved to the next place. */
  drift: MotionValue<number>;
  /** Fills exactly one screen, so that nothing needs scrolling. */
  isOneScreen: boolean;
  /** Beside the wordmark, e.g. what is being searched. */
  headerAction?: React.ReactNode;
  /** Takes the place of wordmark and action for a moment. */
  headerNote?: React.ReactNode;
  children: React.ReactNode;
}

const TABS = [
  { id: "deck", label: "Trips", icon: GalleryVerticalEnd },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "profile", label: "Profile", icon: User },
] as const;

function Tabs({
  activeTab,
  savedCount,
  onSelectTab,
  className,
  tabClassName,
}: Pick<AppShellProps, "activeTab" | "savedCount" | "onSelectTab"> & {
  className: string;
  tabClassName: string;
}) {
  return (
    <nav aria-label="Main" className={className}>
      {TABS.map(({ id, label, icon: Icon }) => {
        const isActive = activeTab === id || (id === "deck" && activeTab === "stopover");
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            aria-current={isActive ? "page" : undefined}
            className={`relative flex min-h-[48px] items-center justify-center gap-2 cursor-pointer t-subhead ${isActive ? "font-bold" : "font-medium"} ${tabClassName}`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.6 : 2} aria-hidden="true" />
            <span>
              {label}
              {id === "saved" && savedCount > 0 && (
                <span className="tabular-nums"> {savedCount}</span>
              )}
            </span>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px] min-[900px]:top-auto min-[900px]:bottom-0"
                style={{ background: "var(--label)" }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  savedCount,
  room,
  drift,
  isOneScreen,
  headerAction,
  headerNote,
  children,
}: AppShellProps) {
  const driftPercent = useTransform(drift, (value) => `${Math.round(value * 100)}%`);
  // The colour follows a finger directly and glides after a button or a key.
  const roomTransition = useTransform(drift, (value) =>
    value > 0 ? "none" : "background-color 0.45s ease-out"
  );
  const tabs = { activeTab, savedCount, onSelectTab };
  const roomColors = room
    ? { "--place": room.place, "--place-next": room.next, "--drift": driftPercent, transition: roomTransition }
    : { background: "var(--bg-grouped)", color: "var(--label)" };

  return (
    <motion.div
      className={`flex w-full flex-col ${isOneScreen ? "h-dvh overflow-hidden" : "min-h-dvh"} ${room ? "place place-room" : ""}`}
      style={roomColors as React.ComponentProps<typeof motion.div>["style"]}
    >
      <header
        className="relative z-30 mx-auto flex w-full max-w-[1080px] shrink-0 items-center gap-3 px-4 min-[900px]:px-6"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <button
          type="button"
          onClick={() => onSelectTab("deck")}
          aria-label="Drift, to the trips"
          className={`min-h-[48px] shrink-0 cursor-pointer min-[900px]:min-h-[64px] ${headerNote ? "hidden min-[900px]:block" : ""}`}
        >
          <DriftLogo />
        </button>
        <Tabs
          {...tabs}
          className="hidden min-[900px]:flex gap-6 ml-6"
          tabClassName="min-h-[64px]"
        />
        <div className="ml-auto flex min-w-0 min-h-[48px] items-center max-[899px]:flex-1 justify-end">
          {headerNote ?? headerAction}
        </div>
      </header>

      <main
        className={
          isOneScreen
            ? "flex min-h-0 w-full flex-1 flex-col overflow-y-auto"
            : "mx-auto w-full max-w-[1080px] flex-1 px-4 pt-3 pb-8 min-[900px]:px-6 min-[900px]:pt-6"
        }
      >
        {children}
      </main>

      {/* Part of the page flow, so it never lies over anything. */}
      <Tabs
        {...tabs}
        className={`${isOneScreen ? "" : "sticky bottom-0 z-30 bg-[var(--bg-grouped)]"} flex shrink-0 border-t border-[var(--separator)] pb-safe min-[900px]:hidden`}
        tabClassName="flex-1"
      />
    </motion.div>
  );
}

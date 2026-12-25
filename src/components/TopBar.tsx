"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  KeyRound,
  LogOut,
  Settings,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { GoogleUserSession, TripBrief, formatMoney } from "@/types/travel";
import { DriftLogo } from "@/components/DriftLogo";

/** The parts of Drift as people see them. Layover is a kind of search inside. */
export type NavId = "discover" | "search" | "layover" | "saved" | "profile";

export interface TopBarProps {
  active: NavId;
  onSelect: (id: NavId) => void;
  user: GoogleUserSession;
  brief: TripBrief;
  savedCount: number;
  isOfflineDemo: boolean;
  hasLiveTravelEngine: boolean;
  hasAnyAiKey: boolean;
  providerLabel: string;
  onOpenBriefEditor: () => void;
  onOpenKeys: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

const NAV: Array<{ id: NavId; label: string }> = [
  { id: "discover", label: "Discover" },
  { id: "search", label: "Search" },
  { id: "layover", label: "Layover" },
  { id: "saved", label: "Saved" },
];

function formatCompactBriefPill(brief: TripBrief): string {
  const budget =
    brief.totalBudget === undefined
      ? "open budget"
      : formatMoney(brief.totalBudget, brief.currency);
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

function describeStatus(params: {
  isOfflineDemo: boolean;
  hasLiveTravelEngine: boolean;
  hasAnyAiKey: boolean;
  providerLabel: string;
}): { label: string; dot: string } {
  const {
    isOfflineDemo,
    hasLiveTravelEngine,
    hasAnyAiKey,
    providerLabel,
  } = params;

  if (isOfflineDemo) return { label: "Own list", dot: "var(--orange)" };
  if (hasLiveTravelEngine || hasAnyAiKey) {
    return {
      label: hasAnyAiKey ? `Live · ${providerLabel}` : "Live prices",
      dot: "var(--green)",
    };
  }
  return { label: "Add Keys", dot: "var(--accent)" };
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
        fontFamily: "var(--font-head)",
      }}
      aria-hidden="true"
    >
      {getUserInitials(user)}
    </span>
  );
}

function AccountMenu({ isOnPicture, ...bar }: TopBarProps & { isOnPicture: boolean }) {
  const { user, brief, onSelect, onOpenBriefEditor, onOpenKeys, onOpenSettings, onSignOut } = bar;
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const status = describeStatus(bar);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setIsOpen(false);
    };
    const handleDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handleDown);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handleDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((now) => !now)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`Google account menu for ${user.name}`}
        className="flex h-[44px] w-[44px] items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
        style={
          isOnPicture
            ? { background: "#ffffff", color: "#15181f" }
            : { background: "var(--fill-2)", color: "var(--label)" }
        }
      >
        <UserAvatar user={user} sizeClass="h-9 w-9" />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Account and settings"
          className="absolute right-0 top-[52px] z-40 w-[288px] rounded-[22px] p-2 shadow-2xl"
          style={{
            background: "var(--bg-cell)",
            color: "var(--label)",
            border: "1px solid var(--separator)",
          }}
        >
          <div
            className="flex items-center gap-2.5 rounded-[14px] px-3 py-2.5 mb-1"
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
              setIsOpen(false);
              onOpenBriefEditor();
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">Trip: {formatCompactBriefPill(brief)}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              onSelect("profile");
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <User className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">Profile</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              onOpenKeys();
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <KeyRound className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">Keys</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 t-caption-1 t-secondary">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: status.dot }}
                aria-hidden="true"
              />
              {status.label}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              onOpenSettings();
            }}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] px-3 t-subhead font-medium transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Settings className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">Settings</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 t-secondary" strokeWidth={2} aria-hidden="true" />
          </button>
          <div
            className="my-1"
            style={{ borderTop: "0.5px solid var(--separator)" }}
          />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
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
  );
}

/** Along the top of wide screens. On a photo or a map it has no background of its own. */
export function TopBar({
  look,
  extra,
  ...bar
}: TopBarProps & { look: "page" | "photo" | "map"; extra?: React.ReactNode }) {
  const { active, onSelect, savedCount } = bar;
  const isOnPicture = look !== "page";
  return (
    <header
      aria-label="Primary navigation"
      className={`grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 min-[1080px]:px-10 ${
        isOnPicture ? "pt-6" : "py-3"
      }`}
      style={{
        color: look === "photo" ? "#ffffff" : look === "map" ? "var(--map-text)" : "var(--label)",
        ...(isOnPicture
          ? {}
          : { background: "var(--bg)", borderBottom: "1px solid var(--separator)" }),
      }}
    >
      <button
        type="button"
        onClick={() => onSelect("discover")}
        className="flex min-h-[44px] items-center justify-self-start rounded-full text-left cursor-pointer"
        aria-label="Drift Discover home"
      >
        <DriftLogo size="sm" showWordmark />
      </button>

      <nav aria-label="Sections" className="flex items-center gap-1 min-[1080px]:gap-3">
        {NAV.map(({ id, label }) => {
          const isActive = id === active;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? "page" : undefined}
              className="relative min-h-[44px] px-3 text-[1.0625rem] font-bold cursor-pointer"
              style={{ fontFamily: "var(--font-head)" }}
            >
              {label}
              {id === "saved" && savedCount > 0 && (
                <span className="ml-1.5 font-medium tabular-nums opacity-80">{savedCount}</span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 bottom-1 h-[3px] rounded-full bg-current"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2.5 justify-self-end">
        {extra}
        <AccountMenu {...bar} isOnPicture={isOnPicture} />
      </div>
    </header>
  );
}

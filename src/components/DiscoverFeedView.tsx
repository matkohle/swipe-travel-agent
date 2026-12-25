"use client";

import React from "react";
import { Compass, Image as ImageIcon, Map as MapIcon, RefreshCw, Search } from "lucide-react";
import { DiscoverMap } from "@/components/discover/DiscoverMap";
import { DiscoverPhoto } from "@/components/discover/DiscoverPhoto";
import { DiscoverTiles } from "@/components/discover/DiscoverTiles";
import type { DiscoverLook, FeedInputs, TripActions } from "@/components/discover/shared";
import type { DiscoverFilter } from "@/lib/demo/offlineData";
import type { ItineraryCard } from "@/types/travel";

interface DiscoverFeedViewProps {
  look: DiscoverLook;
  onChangeLook: (look: DiscoverLook) => void;
  isWide: boolean;
  cards: ItineraryCard[];
  inputs: FeedInputs;
  /** The trip as somebody has changed it since, e.g. in the chat. */
  withChanges: (card: ItineraryCard) => ItineraryCard;
  activeFilter: DiscoverFilter;
  hasMore: boolean;
  actions: TripActions;
  isSearchInterrupted: boolean;
  onContinueSearch: () => void;
  onSelectFilter: (filter: DiscoverFilter) => void;
  onShuffle: () => void;
  onLoadMore: () => void;
  onResetDismissed: () => void;
  onOpenBriefEditor: () => void;
  onGoToSearch: () => void;
  renderChat: (card: ItineraryCard) => React.ReactNode;
}

/** "Photos | Map" in the bar at the top of wide screens. */
export function LookSwitch({
  look,
  onChange,
}: {
  look: DiscoverLook;
  onChange: (look: DiscoverLook) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Show trips as"
      className="flex rounded-full bg-white p-[3px] text-[#15181f]"
    >
      {(
        [
          { id: "photos", label: "Photos", icon: ImageIcon },
          { id: "map", label: "Map", icon: MapIcon },
        ] as const
      ).map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={look === id}
          onClick={() => onChange(id)}
          className="flex h-[38px] items-center gap-2 rounded-full px-4 text-[0.9375rem] font-bold cursor-pointer"
          style={{
            fontFamily: "var(--font-head)",
            ...(look === id ? { background: "#15181f", color: "#ffffff" } : {}),
          }}
        >
          <Icon className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function DiscoverFeedView({
  look,
  onChangeLook,
  isWide,
  cards,
  inputs,
  withChanges,
  activeFilter,
  hasMore,
  actions,
  isSearchInterrupted,
  onContinueSearch,
  onSelectFilter,
  onShuffle,
  onLoadMore,
  onResetDismissed,
  onOpenBriefEditor,
  onGoToSearch,
  renderChat,
}: DiscoverFeedViewProps) {
  if (cards.length === 0) {
    return (
      <section
        aria-label="Discover trips"
        className="mx-auto max-w-[540px] space-y-4 px-4 py-24 text-center min-[900px]:pt-44"
      >
        <Compass
          className="mx-auto h-10 w-10"
          style={{ color: "var(--accent-text)" }}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <h1 className="t-title-1">No trips to show here</h1>
        <p className="t-body t-secondary">
          Bring back the places you have hidden, or search with other dates or another budget.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onSelectFilter("for-you");
              onResetDismissed();
            }}
            className="apple-btn apple-btn--prominent"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Bring them back
          </button>
          <button type="button" onClick={onGoToSearch} className="apple-btn apple-btn--outline">
            <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Search
          </button>
        </div>
      </section>
    );
  }

  if (look === "map") {
    return (
      <DiscoverMap
        isWide={isWide}
        activeFilter={activeFilter}
        inputs={inputs}
        withChanges={withChanges}
        actions={actions}
        isSearchInterrupted={isSearchInterrupted}
        onContinueSearch={onContinueSearch}
        onSelectFilter={onSelectFilter}
        onShowPhotos={() => onChangeLook("photos")}
        onOpenBriefEditor={onOpenBriefEditor}
      />
    );
  }
  if (isWide) {
    return (
      <DiscoverPhoto
        cards={cards}
        activeFilter={activeFilter}
        hasMore={hasMore}
        actions={actions}
        onSelectFilter={onSelectFilter}
        onShuffle={onShuffle}
        onLoadMore={onLoadMore}
        renderChat={renderChat}
      />
    );
  }
  return (
    <DiscoverTiles
      cards={cards}
      activeFilter={activeFilter}
      hasMore={hasMore}
      inputs={inputs}
      withChanges={withChanges}
      actions={actions}
      onSelectFilter={onSelectFilter}
      onShuffle={onShuffle}
      onLoadMore={onLoadMore}
      onOpenMap={() => onChangeLook("map")}
      onOpenBriefEditor={onOpenBriefEditor}
    />
  );
}

"use client";

import React from "react";
import {
  Bookmark,
  Check,
  Compass,
  Eye,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ItineraryCard, LearnedTasteProfile } from "@/types/travel";
import type { DiscoverFilter } from "@/lib/demo/offlineData";
import { ItineraryCardView } from "@/components/ItineraryCardView";

interface DiscoverFeedViewProps {
  cards: ItineraryCard[];
  activeFilter: DiscoverFilter;
  hasMore: boolean;
  savedTrips: ItineraryCard[];
  tasteProfile: LearnedTasteProfile;
  onSelectFilter: (filter: DiscoverFilter) => void;
  onShuffle: () => void;
  onLoadMore: () => void;
  onResetDismissed: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
  onSaveTrip: (card: ItineraryCard) => void;
  onDismissTrip: (card: ItineraryCard) => void;
  onGoToSearch: () => void;
}

const DISCOVER_FILTERS: Array<{ id: DiscoverFilter; label: string }> = [
  { id: "for-you", label: "For You" },
  { id: "weekend", label: "Weekend" },
  { id: "under-budget", label: "Under Budget" },
  { id: "city", label: "City" },
  { id: "beach", label: "Beach & Sun" },
  { id: "culture", label: "Culture" },
  { id: "food", label: "Food" },
  { id: "nature", label: "Nature" },
  { id: "party", label: "Nightlife" },
  { id: "relaxing", label: "Relaxing" },
  { id: "hidden-gems", label: "Hidden Gems" },
];

/**
 * On wide screens a page of eight fills three rows of three, as one card takes two places:
 * first on the left, on the next page on the right.
 */
const isLead = (index: number) => index % 16 === 0 || index % 16 === 9;

export function DiscoverFeedView({
  cards,
  activeFilter,
  hasMore,
  savedTrips,
  tasteProfile,
  onSelectFilter,
  onShuffle,
  onLoadMore,
  onResetDismissed,
  onOpenDetails,
  onSaveTrip,
  onDismissTrip,
  onGoToSearch,
}: DiscoverFeedViewProps) {
  const savedCityKeys = new Set(
    savedTrips.map((trip) => trip.destinationCity.trim().toLowerCase())
  );

  const subtitle =
    tasteProfile.totalSwipes >= 2
      ? `Adapted to your ${tasteProfile.totalSwipes} swipes. Open a trip to check its real prices.`
      : "Trip ideas for your budget and dates. Open one to check its real prices.";

  return (
    <section aria-label="Discover trips" className="space-y-4">
      <header className="px-1 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="t-large-title tracking-tight">Discover</h1>
          <p className="t-subhead t-secondary mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onShuffle}
            className="apple-btn apple-btn--tinted text-[0.9375rem]"
            style={{ padding: "0 14px" }}
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Shuffle</span>
          </button>

          <button
            type="button"
            onClick={onGoToSearch}
            className="apple-btn apple-btn--prominent text-[0.9375rem]"
            style={{ padding: "0 14px" }}
          >
            <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Search</span>
          </button>
        </div>
      </header>

      {/* Quick Filter Chips */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 min-[1080px]:flex-wrap"
        role="tablist"
        aria-label="Filter discover feed"
      >
        {DISCOVER_FILTERS.map((item) => {
          const isActive = activeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectFilter(item.id)}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 t-footnote font-semibold transition-colors cursor-pointer"
              style={{
                background: isActive ? "var(--accent-fill)" : "var(--bg-cell)",
                color: isActive ? "#ffffff" : "var(--label)",
                border: isActive ? "none" : "0.5px solid var(--separator)",
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {cards.length === 0 ? (
        <div className="apple-card p-8 text-center space-y-4">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{
              background: "var(--fill-2)",
              color: "var(--accent-text)",
            }}
          >
            <Compass className="h-7 w-7" strokeWidth={1.85} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="t-title-3">No matching Discover trips</h2>
            <p className="t-subhead t-secondary max-w-[40ch] mx-auto">
              Switch filters, reset dismissed picks, or ask AI Search for a
              custom brief with live fares.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onSelectFilter("for-you");
                onResetDismissed();
              }}
              className="apple-btn apple-btn--tinted"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Reset Feed</span>
            </button>
            <button
              type="button"
              onClick={onGoToSearch}
              className="apple-btn apple-btn--prominent"
            >
              <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Open Search</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 min-[760px]:grid-cols-2 min-[1080px]:grid-cols-3 min-[1080px]:gap-5">
          {cards.map((card, index) => {
            const isSaved = savedCityKeys.has(
              card.destinationCity.trim().toLowerCase()
            );

            return (
              <div key={card.id} className={isLead(index) ? "min-[1080px]:col-span-2" : ""}>
              <ItineraryCardView
                card={card}
                layout={isLead(index) ? "lead" : "tile"}
                onOpenDetails={() => onOpenDetails(card)}
                showTapHint={false}
                footerSlot={
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenDetails(card)}
                      className="apple-btn apple-btn--prominent flex-1 min-w-[140px] text-[0.9375rem]"
                      style={{ padding: "0 14px" }}
                    >
                      <Eye
                        className="h-4 w-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>View &amp; Book</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => onSaveTrip(card)}
                      className="apple-btn apple-btn--tinted text-[0.9375rem] disabled:opacity-75"
                      style={{
                        padding: "0 14px",
                        color: isSaved ? "var(--green-text)" : "var(--label)",
                      }}
                    >
                      {isSaved ? (
                        <Check
                          className="h-4 w-4"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      ) : (
                        <Bookmark
                          className="h-4 w-4"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                      <span>{isSaved ? "Saved" : "Save"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDismissTrip(card)}
                      aria-label={`Hide ${card.destinationCity} from Discover feed`}
                      className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] cursor-pointer transition-colors"
                      style={{
                        background: "var(--fill-2)",
                        color: "var(--label-2)",
                      }}
                    >
                      <X className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                }
              />
              </div>
            );
          })}
          </div>

          {hasMore && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={onLoadMore}
                className="apple-btn apple-btn--tinted"
              >
                <span>Show More Trips</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import React, { useMemo } from "react";
import { ChevronRight, Heart, Map as MapIcon, Search, Shuffle } from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import {
  describeNights,
  describePeople,
  formatTripDates,
  getTripPrice,
} from "@/components/cardHelpers";
import { DISCOVER_FILTERS, type FeedInputs, type TripActions } from "@/components/discover/shared";
import { generateDiscoverFeed, type DiscoverFilter } from "@/lib/demo/offlineData";
import { formatMoney, type ItineraryCard, type TripBrief } from "@/types/travel";

const ROWS: Array<{ filter: DiscoverFilter; title: string }> = [
  { filter: "for-you", title: "Picked for you" },
  { filter: "weekend", title: "Long weekends" },
  { filter: "beach", title: "A few days by the sea" },
  { filter: "food", title: "Good food" },
  { filter: "nature", title: "Out in nature" },
  { filter: "culture", title: "Old towns and museums" },
  { filter: "hidden-gems", title: "Hidden gems" },
];
const TILES_IN_ROW = 7;

const describeWhen = (brief: TripBrief) =>
  brief.timeframeMode === "exact" && brief.startDate && brief.endDate
    ? formatTripDates(brief.startDate, brief.endDate)
    : brief.flexibleWindow;

function TripTile({
  card,
  actions,
  className = "",
}: {
  card: ItineraryCard;
  actions: TripActions;
  className?: string;
}) {
  const isSaved = actions.isSaved(card);
  return (
    <article className={`relative ${className}`} aria-label={card.destinationCity}>
      <button
        type="button"
        onClick={() => actions.onOpen(card)}
        className="block w-full text-left cursor-pointer"
      >
        <span className="block aspect-square overflow-hidden rounded-[24px]">
          <PlacePhoto card={card} width={500} className="h-full w-full" />
        </span>
        <span className="mt-2.5 block t-headline truncate">{card.destinationCity}</span>
        <span className="block t-subhead t-secondary truncate">
          {formatTripDates(card.resolvedStartDate, card.resolvedEndDate)}
        </span>
        <span className="block t-subhead t-secondary tabular-nums truncate">
          <b style={{ color: "var(--label)" }}>{getTripPrice(card).label}</b> flight +{" "}
          {describeNights(card.stay.nights)}
        </span>
      </button>
      <button
        type="button"
        disabled={isSaved}
        onClick={() => actions.onSave(card)}
        aria-label={isSaved ? `${card.destinationCity} is saved` : `Save ${card.destinationCity}`}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center cursor-pointer disabled:cursor-default"
      >
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full shadow-sm"
          style={
            isSaved
              ? { background: "var(--accent-fill)", color: "#ffffff" }
              : { background: "#ffffff", color: "#15181f" }
          }
        >
          <Heart
            className={`h-4.5 w-4.5 ${isSaved ? "fill-current" : ""}`}
            strokeWidth={2.1}
            aria-hidden="true"
          />
        </span>
      </button>
    </article>
  );
}

/** Phones and small windows: rows of square photos, sorted by what people look for. */
export function DiscoverTiles({
  cards,
  activeFilter,
  hasMore,
  inputs,
  withChanges,
  actions,
  onSelectFilter,
  onShuffle,
  onLoadMore,
  onOpenMap,
  onOpenBriefEditor,
}: {
  cards: ItineraryCard[];
  activeFilter: DiscoverFilter;
  hasMore: boolean;
  inputs: FeedInputs;
  /** The trip as somebody has changed it since. */
  withChanges: (card: ItineraryCard) => ItineraryCard;
  actions: TripActions;
  onSelectFilter: (filter: DiscoverFilter) => void;
  onShuffle: () => void;
  onLoadMore: () => void;
  onOpenMap: () => void;
  onOpenBriefEditor: () => void;
}) {
  const { brief } = inputs;
  const rows = useMemo(() => {
    if (activeFilter !== "for-you") return [];
    const shown = new Set<string>();
    return ROWS.flatMap(({ filter, title }) => {
      const trips = generateDiscoverFeed({ ...inputs, filter })
        .filter(({ destinationIata }) => !shown.has(destinationIata))
        .slice(0, TILES_IN_ROW);
      trips.forEach(({ destinationIata }) => shown.add(destinationIata));
      return trips.length > 1 ? [{ filter, title, trips }] : [];
    });
  }, [activeFilter, inputs]);

  return (
    <section aria-label="Discover trips">
      <h1 className="visually-hidden">Discover</h1>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenBriefEditor}
          className="flex min-h-[62px] min-w-0 flex-1 items-center gap-3.5 rounded-full pl-5 pr-4 text-left shadow-[0_4px_16px_rgba(21,24,31,0.1)] cursor-pointer"
          style={{ background: "var(--bg-cell)", border: "1px solid var(--separator)" }}
        >
          <Search className="h-5.5 w-5.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0">
            <span className="block t-headline truncate">
              {brief.totalBudget === undefined
                ? "Where to?"
                : `Where to for ${formatMoney(brief.totalBudget, brief.currency)}?`}
            </span>
            <span className="block t-footnote t-secondary truncate">
              {brief.originCity} · {describeWhen(brief)} · {describePeople(brief.travelers)}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenMap}
          className="flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full t-caption-1 font-bold cursor-pointer"
          style={{ background: "var(--ink)", color: "var(--on-ink)" }}
        >
          <MapIcon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          Map
        </button>
      </div>

      <div
        role="group"
        aria-label="Kinds of trips"
        className="scroll-row -mx-4 mt-3 flex gap-6 px-5 sm:-mx-6 sm:px-7"
        style={{ borderBottom: "1px solid var(--separator)" }}
      >
        {DISCOVER_FILTERS.map(({ id, label }) => {
          const isActive = id === activeFilter;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectFilter(id)}
              className="min-h-[48px] shrink-0 border-b-[3px] text-[1rem] cursor-pointer"
              style={{
                fontFamily: "var(--font-head)",
                fontWeight: isActive ? 700 : 500,
                color: isActive ? "var(--label)" : "var(--label-2)",
                borderColor: isActive ? "var(--label)" : "transparent",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {rows.map(({ filter, title, trips }) => (
        <section key={filter} aria-label={title} className="mt-5">
          <button
            type="button"
            disabled={filter === "for-you"}
            onClick={() => {
              onSelectFilter(filter);
              window.scrollTo(0, 0);
            }}
            className="flex min-h-[44px] items-center gap-1 text-left enabled:cursor-pointer"
          >
            <h2 className="t-title-2">{title}</h2>
            {filter !== "for-you" && (
              <ChevronRight className="h-5 w-5 t-secondary" strokeWidth={2.4} aria-hidden="true" />
            )}
          </button>
          <div className="scroll-row -mx-4 mt-1.5 flex gap-3.5 px-4 sm:-mx-6 sm:px-6">
            {trips.map((trip) => (
              <TripTile
                key={trip.id}
                card={withChanges(trip)}
                actions={actions}
                className="w-[43vw] max-w-[220px] shrink-0 snap-start scroll-ml-4 sm:scroll-ml-6"
              />
            ))}
          </div>
        </section>
      ))}

      {activeFilter !== "for-you" && (
        <div className="mt-5 grid grid-cols-2 gap-x-3.5 gap-y-6 min-[640px]:grid-cols-3 min-[900px]:grid-cols-4">
          {cards.map((card) => (
            <TripTile key={card.id} card={card} actions={actions} />
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
        {activeFilter !== "for-you" && hasMore && (
          <button type="button" onClick={onLoadMore} className="apple-btn apple-btn--ink">
            Show more trips
          </button>
        )}
        <button type="button" onClick={onShuffle} className="apple-btn apple-btn--outline">
          <Shuffle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Shuffle
        </button>
      </div>
      <p className="mt-4 text-center t-footnote t-secondary">
        Prices with “~” are estimates for {describePeople(brief.travelers)}. Open a trip and Drift
        looks up the real ones.
      </p>
    </section>
  );
}

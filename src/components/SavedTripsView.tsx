"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BedDouble,
  Bookmark,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  MessageCircle,
  Plane,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import { TripCosts } from "@/components/TripCosts";
import { useIsWide } from "@/lib/browser/useIsWide";
import { ItineraryCard, formatMoney } from "@/types/travel";
import {
  formatDateRange,
  describeFlight,
  formatItinerarySummaryText,
  getActivitiesTotal,
  getBudgetStatus,
  hasEstimates,
} from "@/components/cardHelpers";

interface SavedTripsViewProps {
  savedTrips: ItineraryCard[];
  onOpenDetails: (card: ItineraryCard) => void;
  onAsk: (card: ItineraryCard) => void;
  onRemoveTrip: (cardId: string) => void;
  onGoToDiscover: () => void;
  onGoToSearch?: () => void;
  onSwipeTogether: () => void;
  /** Something to say above the list, e.g. about trips from before signing in. */
  notice?: React.ReactNode;
}

export function SavedTripsView({
  savedTrips,
  onOpenDetails,
  onAsk,
  onRemoveTrip,
  onGoToDiscover,
  onGoToSearch,
  onSwipeTogether,
  notice,
}: SavedTripsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const isWide = useIsWide();
  /** One trip alone looks better as a wide row. */
  const isGrid = savedTrips.length > 1;

  const stats = useMemo(() => {
    if (savedTrips.length === 0) return null;
    const lowestTrip = savedTrips.reduce((min, cur) =>
      cur.estimatedTotal < min.estimatedTotal ? cur : min
    );
    const totalPerDay = savedTrips.reduce(
      (sum, card) => sum + card.estimatedTotal / Math.max(1, card.durationDays),
      0
    );
    const avgPerDay = Math.round(totalPerDay / savedTrips.length);

    return {
      count: savedTrips.length,
      lowestLabel: `${hasEstimates(lowestTrip) ? "~" : ""}${formatMoney(lowestTrip.estimatedTotal, lowestTrip.currency)}`,
      avgPerDayLabel: `${savedTrips.some(hasEstimates) ? "~" : ""}${formatMoney(avgPerDay, savedTrips[0].currency)}`,
    };
  }, [savedTrips]);

  const handleCopySummary = async (card: ItineraryCard) => {
    const text = formatItinerarySummaryText(card);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(card.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === card.id ? null : prev));
      }, 2200);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  return (
    <section aria-label="Saved trips" className="space-y-5">
      <header className="px-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="t-large-title tracking-tight">Saved</h1>
          <p className="t-subhead t-secondary mt-0.5">
            Compare your trips, plan them and open the booking pages.
          </p>
        </div>
      </header>

      {notice}

      <div className="space-y-5 min-[1080px]:grid min-[1080px]:grid-cols-[minmax(0,1fr)_330px] min-[1080px]:items-start min-[1080px]:gap-5 min-[1080px]:space-y-0">
      <div className="space-y-5 min-[1080px]:sticky min-[1080px]:top-[88px] min-[1080px]:order-last min-[1080px]:space-y-4">
      <div className="apple-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Users
            className="h-5 w-5 shrink-0"
            style={{ color: "var(--accent-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <div className="min-w-[180px]">
            <p className="t-subhead font-semibold">Swipe together</p>
            <p className="t-caption-1 t-secondary">
              Send a link. Your friend swipes the same places, and you see what you both like.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSwipeTogether}
          className="apple-btn apple-btn--tinted text-[0.9375rem]"
          style={{ padding: "0 14px" }}
        >
          Start
        </button>
      </div>

          {/* Comparison Strip */}
          {stats && (
            <div
              className="grid grid-cols-3 gap-2.5 min-[1080px]:grid-cols-1"
              role="region"
              aria-label="Saved trips comparison summary"
            >
              <div className="apple-card p-3.5 min-w-0 min-[1080px]:flex min-[1080px]:items-center min-[1080px]:justify-between">
                <div className="t-caption-1 font-medium t-secondary">Saved</div>
                <div className="t-title-2 tabular-nums font-bold mt-0.5">
                  {stats.count}
                </div>
              </div>
              <div className="apple-card p-3.5 min-w-0 min-[1080px]:flex min-[1080px]:items-center min-[1080px]:justify-between">
                <div className="t-caption-1 font-medium t-secondary">
                  Lowest Cost
                </div>
                <div className="t-title-2 max-[430px]:!text-[1.125rem] tabular-nums font-bold mt-0.5 truncate">
                  {stats.lowestLabel}
                </div>
              </div>
              <div className="apple-card p-3.5 min-w-0 min-[1080px]:flex min-[1080px]:items-center min-[1080px]:justify-between">
                <div className="t-caption-1 font-medium t-secondary">
                  Avg / Day
                </div>
                <div className="t-title-2 max-[430px]:!text-[1.125rem] tabular-nums font-bold mt-0.5 truncate">
                  {stats.avgPerDayLabel}
                </div>
              </div>
            </div>
          )}
          {isWide && savedTrips.length > 0 && <TripCosts trips={savedTrips} />}
      </div>

      {savedTrips.length === 0 ? (
        <div className="apple-card p-8 text-center space-y-4">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{
              background: "var(--fill-2)",
              color: "var(--accent-text)",
            }}
          >
            <Bookmark className="h-7 w-7" strokeWidth={1.85} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="t-title-3">No saved trips yet</h2>
            <p className="t-subhead t-secondary max-w-[38ch] mx-auto">
              Swipe right on itineraries you like in Discover to compare prices
              and keep booking links handy.
            </p>
          </div>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToDiscover}
              className="apple-btn apple-btn--prominent"
            >
              <Compass className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
              <span>Discover Trips</span>
            </button>
            {onGoToSearch && (
              <button
                type="button"
                onClick={onGoToSearch}
                className="apple-btn apple-btn--tinted"
              >
                <Search className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
                <span>Search</span>
              </button>
            )}
          </div>
        </div>
      ) : (
          <div
            className={`space-y-3.5 ${
              isGrid ? "min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:gap-5 min-[1080px]:space-y-0" : ""
            }`}
          >
            {savedTrips.map((card) => {
              const budgetStatus = getBudgetStatus(card);
              const isCopied = copiedId === card.id;
              const mark = hasEstimates(card) ? "~" : "";

              return (
                <article
                  key={card.id}
                  className={`apple-card overflow-hidden ${isGrid ? "card-lift" : ""}`}
                  aria-label={`${card.destinationCity}, ${card.destinationCountry}`}
                >
                  <div
                    className={`flex flex-col min-[640px]:flex-row ${isGrid ? "min-[1080px]:h-full min-[1080px]:flex-col" : ""}`}
                  >
                    {/* Thumbnail */}
                    <button
                      type="button"
                      onClick={() => onOpenDetails(card)}
                      className={`card-photo relative h-44 min-[640px]:h-auto min-[640px]:w-48 shrink-0 overflow-hidden text-left cursor-pointer ${
                        isGrid ? "min-[1080px]:h-52 min-[1080px]:w-full" : "min-[1080px]:w-72"
                      }`}
                      style={{ background: card.heroAccentColor || "#1c1c1e" }}
                      aria-label={`Inspect ${card.destinationCity} details`}
                    >
                      <PlacePhoto card={card} width={isWide ? 1280 : 500} className="h-full w-full" />
                    </button>

                    {/* Details */}
                    <div className="flex-1 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="t-title-3 truncate">
                            {card.destinationCity}, {card.destinationCountry}
                          </h2>
                          <p className="t-footnote t-secondary mt-0.5">
                            {formatDateRange(
                              card.resolvedStartDate,
                              card.resolvedEndDate
                            )}{" "}
                            · {card.durationDays}d ·{" "}
                            {card.travelers === 1
                              ? "1 guest"
                              : `${card.travelers} guests`}
                          </p>
                        </div>

                        <div className="shrink-0 sm:text-right">
                          <div className="t-title-3 tabular-nums font-bold">
                            {mark}
                            {formatMoney(
                              card.flight.price.amount + card.stay.price.amount,
                              card.currency
                            )}
                            {card.activities.length > 0 && (
                              <span className="ml-1 t-caption-2 font-normal t-secondary">
                                excl. act.
                              </span>
                            )}
                          </div>
                          {card.activities.length > 0 && (
                            <div className="t-caption-2 t-secondary tabular-nums">
                              {mark}
                              {formatMoney(
                                card.flight.price.amount +
                                  card.stay.price.amount +
                                  getActivitiesTotal(card),
                                card.currency
                              )}{" "}
                              incl. activities
                            </div>
                          )}
                          {budgetStatus && (
                          <span
                            className="inline-flex items-center gap-1 t-caption-1 font-semibold tabular-nums"
                            style={{
                              color: budgetStatus.isOver
                                ? "var(--orange-text)"
                                : "var(--green-text)",
                            }}
                          >
                            {budgetStatus.isOver ? (
                              <AlertCircle
                                className="h-3.5 w-3.5"
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            ) : (
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            )}
                            {budgetStatus.label}
                          </span>
                          )}
                        </div>
                      </div>

                      <p className="t-subhead t-secondary line-clamp-2">
                        {card.tagline}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 t-caption-1 t-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Plane className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>
                            From {card.flight.originIata} · {describeFlight(card.flight)}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                          <BedDouble className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span className="truncate">{card.stay.name}</span>
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenDetails(card)}
                          className="apple-btn apple-btn--tinted text-[0.9375rem]"
                          style={{ padding: "0 14px" }}
                        >
                          <ExternalLink
                            className="h-4 w-4"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>View &amp; Book</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onAsk(card)}
                          aria-label={`Ask about ${card.destinationCity}`}
                          className="apple-btn apple-btn--tinted text-[0.9375rem]"
                          style={{ padding: "0 14px" }}
                        >
                          <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          <span>Ask</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopySummary(card)}
                          className="apple-btn apple-btn--tinted text-[0.9375rem]"
                          style={{
                            padding: "0 14px",
                            color: isCopied
                              ? "var(--green-text)"
                              : "var(--label)",
                          }}
                        >
                          {isCopied ? (
                            <>
                              <Check
                                className="h-4 w-4"
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy
                                className="h-4 w-4"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                              <span>Copy Summary</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onRemoveTrip(card.id)}
                          className="apple-btn apple-btn--tinted text-[0.9375rem]"
                          style={{
                            padding: "0 14px",
                            color: "var(--red-text)",
                          }}
                          aria-label={`Remove ${card.destinationCity} from saved trips`}
                        >
                          <Trash2
                            className="h-4 w-4"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
      )}
      </div>
    </section>
  );
}

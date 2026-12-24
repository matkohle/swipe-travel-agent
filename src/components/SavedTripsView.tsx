"use client";

import React, { useRef, useState } from "react";
import { Check, Copy, Trash2 } from "lucide-react";
import { PlaceName } from "@/components/PlaceName";
import { PlacePhoto } from "@/components/PlacePhoto";
import {
  describeCardPrice,
  formatDateRange,
  formatItinerarySummaryText,
  describeBudgetFit,
  getPriceRanges,
} from "@/components/cardHelpers";
import { placeColor } from "@/lib/constants/images";
import type { ItineraryCard } from "@/types/travel";

interface SavedTripsViewProps {
  /** Shown above the trips, or above the hint that there are none. */
  notice?: React.ReactNode;
  savedTrips: ItineraryCard[];
  onOpenDetails: (card: ItineraryCard) => void;
  onRemoveTrip: (cardId: string) => void;
  onGoToDeck: () => void;
  onSwipeTogether: () => void;
}

const nameSize = () => 60;

export function SavedTripsView({
  notice,
  savedTrips,
  onOpenDetails,
  onRemoveTrip,
  onGoToDeck,
  onSwipeTogether,
}: SavedTripsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  /** The first tap on the bin asks, the second one removes. */
  const [removingId, setRemovingId] = useState<string | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const remove = (id: string) => {
    // The button disappears, so the focus needs a new home.
    sectionRef.current?.focus({ preventScroll: true });
    onRemoveTrip(id);
  };

  const handleCopySummary = async (card: ItineraryCard) => {
    try {
      await navigator.clipboard.writeText(formatItinerarySummaryText(card));
      setCopiedId(card.id);
      window.setTimeout(
        () => setCopiedId((prev) => (prev === card.id ? null : prev)),
        2200
      );
    } catch {
      setCopyFailedId(card.id);
    }
  };

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label="Saved trips"
      className="space-y-5 outline-none"
    >
      <h1 className="t-poster">Saved</h1>

      {notice}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={onSwipeTogether} className="apple-btn apple-btn--outline">
          Swipe together
        </button>
        <p className="t-footnote t-secondary">Find where you and a friend both want to go.</p>
      </div>

      {savedTrips.length === 0 ? (
        <div className="space-y-4">
          <p className="t-body max-w-[40ch]">
            Nothing here yet. Swipe right on a trip, or press Save, and it stays
            here in this browser.
          </p>
          <button
            type="button"
            onClick={onGoToDeck}
            className="apple-btn apple-btn--prominent"
          >
            Swipe some trips
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 min-[700px]:grid-cols-2 min-[1000px]:grid-cols-3">
          {savedTrips.map((card) => {
            const budgetFit = describeBudgetFit(card);
            const isCopied = copiedId === card.id;
            return (
              <li key={card.id} className="min-w-0">
                <article
                  className="place flex h-full flex-col"
                  aria-label={`${card.destinationCity}, ${card.destinationCountry}`}
                  style={{ "--place": placeColor(card) } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDetails(card)}
                    aria-label={`Open ${card.destinationCity}`}
                    className="block w-full text-left cursor-pointer"
                  >
                    <PlacePhoto card={card} width={500} className="h-40 w-full" />
                    <span className="block px-3 pt-2.5">
                      <PlaceName
                        as="span"
                        name={card.destinationCity}
                        maxSize={nameSize}
                      />
                      <span className="mt-1 block t-title-3 tabular-nums">
                        {getPriceRanges(card).exclRangeLabel}
                      </span>
                      <span className="block t-footnote t-secondary">
                        {describeCardPrice(card)}
                      </span>
                      <span className="block t-footnote t-secondary">
                        {formatDateRange(card.resolvedStartDate, card.resolvedEndDate)}
                      </span>
                      {budgetFit && (
                        <span className="block t-footnote font-semibold">
                          {budgetFit.charAt(0).toUpperCase() + budgetFit.slice(1)}
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="mt-auto flex gap-2 p-3">
                    <button
                      type="button"
                      onClick={() => onOpenDetails(card)}
                      aria-label={`Details for ${card.destinationCity}`}
                      className="apple-btn apple-btn--outline flex-1"
                      style={{ padding: "0 12px" }}
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(card)}
                      className="apple-btn apple-btn--tinted flex-1"
                      style={{ padding: "0 12px" }}
                    >
                      {isCopied ? (
                        <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                      )}
                      {isCopied
                        ? "Copied"
                        : copyFailedId === card.id
                          ? "Cannot copy"
                          : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        removingId === card.id
                          ? remove(card.id)
                          : setRemovingId(card.id)
                      }
                      onBlur={() => setRemovingId(null)}
                      aria-label={
                        removingId === card.id
                          ? `Yes, remove ${card.destinationCity}`
                          : `Remove ${card.destinationCity} from saved trips`
                      }
                      className="apple-btn apple-btn--tinted"
                      style={{ padding: "0 14px" }}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                      {removingId === card.id && "Remove?"}
                    </button>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

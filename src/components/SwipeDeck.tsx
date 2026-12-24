"use client";

import React, { useEffect, useMemo, useRef } from "react";
import type { MotionValue } from "framer-motion";
import { X } from "lucide-react";
import { SwipeStage, UndoButton, useSwipe } from "@/components/SwipeStage";
import { withStayForBudget } from "@/components/cardHelpers";
import { getTripCost } from "@/lib/pricing/budget";
import { getTripReason } from "@/lib/preferences/reason";
import {
  kindsOf,
  type ItineraryCard,
  type LearnedTasteProfile,
  type TripBrief,
} from "@/types/travel";

interface SwipeDeckProps {
  deck: ItineraryCard[];
  brief: TripBrief;
  tasteProfile: LearnedTasteProfile;
  savedCount: number;
  isLoading: boolean;
  loadingStage: string;
  error: string | null;
  /** Something about this search the person should know, e.g. that nothing fits. */
  notice: string | null;
  /** The trips come from the built-in list, so asking again finds nothing new. */
  isBuiltIn: boolean;
  canUndo: boolean;
  /** "Only new places" is leaving countries out of this search. */
  hasHiddenPlaces: boolean;
  onShowAllPlaces: () => void;
  isInteractive: boolean;
  /** How far the top card has been dragged, from 0 to 1. Colours the room. */
  drift: MotionValue<number>;
  onSwipeRight: (card: ItineraryCard) => void;
  onSwipeLeft: (card: ItineraryCard) => void;
  onUndo: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
  onRetry: () => void;
  onUseBuiltIn: () => void;
  onRestart: () => void;
  onEditBrief: () => void;
  onOpenSaved: () => void;
  onSwipeTogether: () => void;
  onDismissNotice: () => void;
}

/** A full-size message in place of the deck. */
function DeckMessage({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-end gap-3 px-4 pb-6 min-[900px]:justify-center">
      <h1 className="t-poster">{title}</h1>
      <p className="t-body max-w-[46ch]">{text}</p>
      <div className="mt-3 flex flex-col gap-2">{children}</div>
    </section>
  );
}

export function SwipeDeck({
  deck: found,
  brief,
  tasteProfile,
  savedCount,
  isLoading,
  loadingStage,
  error,
  notice,
  isBuiltIn,
  canUndo,
  hasHiddenPlaces,
  onShowAllPlaces,
  isInteractive,
  drift,
  onSwipeRight,
  onSwipeLeft,
  onUndo,
  onOpenDetails,
  onRetry,
  onUseBuiltIn,
  onRestart,
  onEditBrief,
  onOpenSaved,
  onSwipeTogether,
  onDismissNotice,
}: SwipeDeckProps) {
  const deck = useMemo(() => found.map(withStayForBudget), [found]);
  const topCard = deck[0];
  const { direction, swipe } = useSwipe({
    topCard,
    drift,
    isInteractive,
    onSwipeLeft,
    onSwipeRight,
    onUndo,
    onOpenDetails,
  });

  // The start flow and used-up buttons take the focus with them when they go.
  const sectionRef = useRef<HTMLElement>(null);
  const topCardId = topCard?.id;
  useEffect(() => {
    if (topCardId && isInteractive && document.activeElement === document.body) {
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, [topCardId, isInteractive]);

  if (!topCard && isLoading) {
    return (
      <section
        aria-busy="true"
        role="status"
        className="flex flex-1 flex-col justify-end px-4 pb-6"
      >
        <p className="t-poster">Finding trips</p>
        <p className="t-body mt-3">{loadingStage}…</p>
      </section>
    );
  }

  if (!topCard && error) {
    return (
      <DeckMessage title="That did not work." text={error}>
        <button type="button" onClick={onRetry} className="apple-btn apple-btn--prominent">
          Try again
        </button>
        <button type="button" onClick={onUseBuiltIn} className="apple-btn apple-btn--tinted">
          Show built-in trips
        </button>
      </DeckMessage>
    );
  }

  if (!topCard) {
    return (
      <DeckMessage
        title={hasHiddenPlaces ? tasteProfile.excludedDestinations.length > 0 ? "You have seen all the new places." : "No new places here." : "You have seen them all."}
        text={
          hasHiddenPlaces
            ? "Only new places is on, so trips to countries you have been to are left out. Turn it off to see them, or change the search."
            : isBuiltIn
            ? "Drift has no more built-in trips for this search. Look at what you saved, or go through the ones you passed on again."
            : "Ask for new ideas, or change what you are looking for."
        }
      >
        {hasHiddenPlaces && (
          <button type="button" onClick={onShowAllPlaces} className="apple-btn apple-btn--prominent">
            Turn off Only new places
          </button>
        )}
        {!isBuiltIn && (
          <button type="button" onClick={onRetry} className="apple-btn apple-btn--prominent">
            Find more trips
          </button>
        )}
        {savedCount > 0 && (
          <button
            type="button"
            onClick={onOpenSaved}
            className={`apple-btn ${isBuiltIn && !hasHiddenPlaces ? "apple-btn--prominent" : "apple-btn--tinted"}`}
          >
            See {savedCount === 1 ? "your saved trip" : `your ${savedCount} saved trips`}
          </button>
        )}
        {isBuiltIn && (
          <button type="button" onClick={onRestart} className="apple-btn apple-btn--tinted">
            Show passed trips again
          </button>
        )}
        <button type="button" onClick={onSwipeTogether} className="apple-btn apple-btn--tinted">
          Swipe together
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onEditBrief} className="apple-btn apple-btn--tinted flex-1">
            Change the search
          </button>
          {canUndo && <UndoButton canUndo={canUndo} onUndo={onUndo} />}
        </div>
      </DeckMessage>
    );
  }

  const reasonFor = (card: ItineraryCard) =>
    getTripReason({
      kinds: kindsOf(card),
      styles: card.styles,
      cost: getTripCost(card),
      route: {
        originIata: card.flight.originIata,
        destinationIata: card.destinationIata,
        ...(card.region !== "anywhere" ? { destinationRegion: card.region } : {}),
      },
      startDate: card.resolvedStartDate,
      nights: card.stay.nights,
      tagline: card.tagline,
      brief,
      taste: tasteProfile,
    });

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label="Trips to swipe"
      className="outline-none flex min-h-0 flex-1 flex-col"
    >
      {notice && (
        <div className="flex shrink-0 items-start gap-1 pl-4 pr-1 pb-1">
          <p role="status" className="max-h-[72px] flex-1 overflow-y-auto pt-1 t-footnote font-medium">
            {notice}
          </p>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss this message"
            className="-mt-2 flex h-[44px] w-[44px] shrink-0 items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      )}

      <SwipeStage
        cards={deck.slice(0, 2).map((card) => ({ card, reason: reasonFor(card) }))}
        labels={{ left: "Pass", right: "Save" }}
        direction={direction}
        drift={drift}
        canUndo={canUndo}
        onSwipe={swipe}
        onUndo={onUndo}
        onOpenDetails={onOpenDetails}
      />
    </section>
  );
}

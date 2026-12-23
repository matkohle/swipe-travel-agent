"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
  type PanInfo,
} from "framer-motion";
import { ArrowLeft, ArrowRight, Undo2, X } from "lucide-react";
import { TripCard } from "@/components/TripCard";
import { getTripCost } from "@/lib/pricing/budget";
import { getTripReason } from "@/lib/preferences/reason";
import {
  kindsOf,
  type ItineraryCard,
  type LearnedTasteProfile,
  type TripBrief,
} from "@/types/travel";

type Direction = "left" | "right";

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
  onDismissNotice: () => void;
}

const SWIPE_DISTANCE = 100;
const SWIPE_VELOCITY = 480;
const EASE = [0.32, 0.72, 0, 1] as const;

const cardVariants = {
  waiting: { x: 0, opacity: 1 },
  exit: ({ direction, isCalm }: { direction: Direction; isCalm: boolean }) =>
    isCalm
      ? { opacity: 0, zIndex: 20, transition: { duration: 0.12 } }
      : {
          x: (direction === "right" ? 1 : -1) * (window.innerWidth + 60),
          zIndex: 20,
          transition: { duration: 0.32, ease: EASE, zIndex: { duration: 0 } },
        },
};

function SwipeCard({
  card,
  reason,
  isTop,
  isCalm,
  drift,
  onSwipe,
  onOpenDetails,
}: {
  card: ItineraryCard;
  reason: string;
  isTop: boolean;
  isCalm: boolean;
  drift: MotionValue<number>;
  onSwipe: (direction: Direction) => void;
  onOpenDetails: () => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], isCalm ? [0, 0, 0] : [-4, 0, 4]);
  const saveOpacity = useTransform(x, [20, SWIPE_DISTANCE], [0, 1]);
  const passOpacity = useTransform(x, [-SWIPE_DISTANCE, -20], [1, 0]);
  const isDraggingRef = useRef(false);

  useMotionValueEvent(x, "change", (value) => {
    if (isDraggingRef.current) drift.set(Math.min(1, Math.abs(value) / 260));
  });

  const handleDragEnd = (_event: unknown, { offset, velocity }: PanInfo) => {
    const isRight = offset.x > SWIPE_DISTANCE || velocity.x > SWIPE_VELOCITY;
    const isLeft = offset.x < -SWIPE_DISTANCE || velocity.x < -SWIPE_VELOCITY;
    if (isRight || isLeft) {
      isDraggingRef.current = false;
      onSwipe(isRight ? "right" : "left");
      return;
    }
    // The click that ends a drag must not open the details.
    window.setTimeout(() => {
      isDraggingRef.current = false;
      drift.set(0);
    }, 60);
  };

  return (
    <motion.div
      style={{ x, rotate, zIndex: isTop ? 10 : 0, touchAction: "pan-y" }}
      drag={isTop ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragStart={() => {
        isDraggingRef.current = true;
      }}
      onDragEnd={handleDragEnd}
      variants={cardVariants}
      initial={false}
      animate="waiting"
      exit="exit"
      inert={!isTop}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
    >
      <TripCard
        card={card}
        reason={reason}
        onOpenDetails={() => {
          if (!isDraggingRef.current) onOpenDetails();
        }}
      />
      {(
        [
          { label: "Save", side: "left-4", opacity: saveOpacity },
          { label: "Pass", side: "right-4", opacity: passOpacity },
        ] as const
      ).map(({ label, side, opacity }) => (
        <motion.span
          key={label}
          aria-hidden="true"
          style={{
            opacity,
            background: "var(--action)",
            color: "var(--on-action)",
          }}
          className={`pointer-events-none absolute top-4 ${side} px-4 py-2 t-title-1`}
        >
          {label}
        </motion.span>
      ))}
    </motion.div>
  );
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
  deck,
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
  onDismissNotice,
}: SwipeDeckProps) {
  const isCalm = Boolean(useReducedMotion());
  const [direction, setDirection] = useState<Direction>("right");
  const topCard = deck[0];

  const swipe = useCallback(
    (nextDirection: Direction) => {
      if (!topCard) return;
      setDirection(nextDirection);
      drift.set(0);
      if (nextDirection === "right") onSwipeRight(topCard);
      else onSwipeLeft(topCard);
    },
    [drift, onSwipeLeft, onSwipeRight, topCard]
  );

  useEffect(() => {
    if (!isInteractive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const isTyping =
        e.target instanceof Element &&
        e.target.closest("input, textarea, select, [contenteditable]") !== null;
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") swipe("left");
      else if (e.key === "ArrowRight") swipe("right");
      else if (e.key === "ArrowUp" && topCard) onOpenDetails(topCard);
      else if (e.key === "ArrowDown") onUndo();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isInteractive, onOpenDetails, onUndo, swipe, topCard]);

  // The start flow and used-up buttons take the focus with them when they go.
  const sectionRef = useRef<HTMLElement>(null);
  const topCardId = topCard?.id;
  useEffect(() => {
    if (topCardId && isInteractive && document.activeElement === document.body) {
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, [topCardId, isInteractive]);

  const undoButton = (
    <button
      type="button"
      onClick={onUndo}
      // Not `disabled`: that would drop the keyboard focus after each undo.
      aria-disabled={!canUndo}
      aria-label="Undo the last swipe"
      title="Undo (down arrow)"
      className="apple-btn apple-btn--tinted shrink-0 aria-disabled:opacity-35 aria-disabled:cursor-default"
      style={{ padding: "0 16px", minHeight: 52 }}
    >
      <Undo2 className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
    </button>
  );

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
        title={hasHiddenPlaces ? "No new places left." : "You have seen them all."}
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
            className={`apple-btn ${isBuiltIn ? "apple-btn--prominent" : "apple-btn--tinted"}`}
          >
            See {savedCount === 1 ? "your saved trip" : `your ${savedCount} saved trips`}
          </button>
        )}
        {isBuiltIn && (
          <button type="button" onClick={onRestart} className="apple-btn apple-btn--tinted">
            Show passed trips again
          </button>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onEditBrief} className="apple-btn apple-btn--tinted flex-1">
            Change the search
          </button>
          {canUndo && undoButton}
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

      <div className="relative mx-auto min-h-0 w-full max-w-[1080px] flex-1">
        <AnimatePresence custom={{ direction, isCalm }}>
          {deck.slice(0, 2).map((card, index) => (
            <SwipeCard
              key={card.id}
              card={card}
              reason={reasonFor(card)}
              isTop={index === 0}
              isCalm={isCalm}
              drift={drift}
              onSwipe={swipe}
              onOpenDetails={() => onOpenDetails(card)}
            />
          ))}
        </AnimatePresence>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {topCard.destinationCity}, {topCard.destinationCountry}
      </p>

      <div
        role="group"
        aria-label={`Decide on ${topCard.destinationCity}`}
        className="mx-auto flex w-full max-w-[1080px] shrink-0 gap-2 px-4 py-2.5 min-[900px]:px-6 min-[900px]:py-4"
      >
        <button
          type="button"
          onClick={() => swipe("left")}
          className="apple-btn apple-btn--outline flex-1"
          style={{ minHeight: 52 }}
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          Pass
        </button>
        {undoButton}
        <button
          type="button"
          onClick={() => swipe("right")}
          className="apple-btn apple-btn--prominent flex-1"
          style={{ minHeight: 52 }}
        >
          Save
          <ArrowRight className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

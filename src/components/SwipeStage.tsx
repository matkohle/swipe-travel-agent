"use client";

/* The card stack with its two buttons, shared by the deck and by Swipe together. */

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
import { ArrowLeft, ArrowRight, Undo2 } from "lucide-react";
import { TripCard } from "@/components/TripCard";
import type { ItineraryCard } from "@/types/travel";

type Direction = "left" | "right";

export interface SwipeLabels {
  left: string;
  right: string;
}

export interface StageCard {
  card: ItineraryCard;
  reason: string;
  stayOnly?: string;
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
  stayOnly,
  labels,
  isTop,
  isCalm,
  drift,
  onSwipe,
  onOpenDetails,
}: {
  card: ItineraryCard;
  reason: string;
  stayOnly?: string;
  labels: SwipeLabels;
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
        stayOnly={stayOnly}
        onOpenDetails={() => {
          if (!isDraggingRef.current) onOpenDetails();
        }}
      />
      {[
        { label: labels.right, side: "left-4", opacity: saveOpacity },
        { label: labels.left, side: "right-4", opacity: passOpacity },
      ].map(({ label, side, opacity }) => (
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

/** A swipe by button, key or finger. Left and right arrows swipe, up opens, down undoes. */
export function useSwipe({
  topCard,
  drift,
  isInteractive,
  onSwipeLeft,
  onSwipeRight,
  onUndo,
  onOpenDetails,
}: {
  topCard: ItineraryCard | undefined;
  drift: MotionValue<number>;
  isInteractive: boolean;
  onSwipeLeft: (card: ItineraryCard) => void;
  onSwipeRight: (card: ItineraryCard) => void;
  onUndo: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
}) {
  const [direction, setDirection] = useState<Direction>("right");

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

  return { direction, swipe };
}

export function UndoButton({ canUndo, onUndo }: { canUndo: boolean; onUndo: () => void }) {
  return (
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
}

export function SwipeStage({
  cards,
  labels,
  direction,
  drift,
  canUndo,
  onSwipe,
  onUndo,
  onOpenDetails,
}: {
  /** The top card first. There must be one. */
  cards: StageCard[];
  labels: SwipeLabels;
  direction: Direction;
  drift: MotionValue<number>;
  canUndo: boolean;
  onSwipe: (direction: Direction) => void;
  onUndo: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
}) {
  const isCalm = Boolean(useReducedMotion());
  const topCard = cards[0].card;

  return (
    <>
      <div className="relative mx-auto min-h-0 w-full max-w-[1080px] flex-1">
        <AnimatePresence custom={{ direction, isCalm }}>
          {cards.slice(0, 2).map(({ card, reason, stayOnly }, index) => (
            <SwipeCard
              key={card.id}
              card={card}
              reason={reason}
              stayOnly={stayOnly}
              labels={labels}
              isTop={index === 0}
              isCalm={isCalm}
              drift={drift}
              onSwipe={onSwipe}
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
          onClick={() => onSwipe("left")}
          className="apple-btn apple-btn--outline flex-1"
          style={{ minHeight: 52 }}
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          {labels.left}
        </button>
        <UndoButton canUndo={canUndo} onUndo={onUndo} />
        <button
          type="button"
          onClick={() => onSwipe("right")}
          className="apple-btn apple-btn--prominent flex-1"
          style={{ minHeight: 52 }}
        >
          {labels.right}
          <ArrowRight className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

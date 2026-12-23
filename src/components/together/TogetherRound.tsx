"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue } from "framer-motion";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { SwipeStage, useSwipe } from "@/components/SwipeStage";
import { TogetherScreen } from "@/components/together/TogetherScreen";
import { placeColor } from "@/lib/constants/images";
import type { SharedPlace } from "@/lib/together/places";

const LABELS = { left: "No", right: "Yes" };

/** Yes or no to each place of a shared deck. Nothing is saved or learned from it. */
export function TogetherRound({
  places,
  onDone,
  onLogo,
}: {
  places: SharedPlace[];
  onDone: (answers: boolean[]) => void;
  onLogo?: () => void;
}) {
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const drift = useMotionValue(0);
  const sectionRef = useRef<HTMLElement>(null);
  const [current, next] = places.slice(answers.length);

  const answer = useCallback(
    (yes: boolean) => {
      const given = [...answers, yes];
      if (given.length > places.length) return;
      setAnswers(given);
      if (given.length === places.length) onDone(given);
    },
    [answers, onDone, places.length]
  );
  const undo = useCallback(() => setAnswers((given) => given.slice(0, -1)), []);
  const openDetails = useCallback(() => setIsDetailOpen(true), []);
  const closeDetails = useCallback(() => setIsDetailOpen(false), []);
  const { direction, swipe } = useSwipe({
    topCard: current?.card,
    drift,
    isInteractive: !isDetailOpen,
    onSwipeLeft: () => answer(false),
    onSwipeRight: () => answer(true),
    onUndo: undo,
    onOpenDetails: openDetails,
  });

  useEffect(() => sectionRef.current?.focus({ preventScroll: true }), []);

  if (!current) return null;
  const place = placeColor(current.card);

  return (
    <>
      <TogetherScreen
        room={{ place, next: next ? placeColor(next.card) : place, drift }}
        onLogo={onLogo}
        aside={
          <p className="t-subhead font-semibold tabular-nums">
            {answers.length + 1} of {places.length}
          </p>
        }
      >
        <section
          ref={sectionRef}
          tabIndex={-1}
          aria-label="Places to say yes or no to"
          className="outline-none flex min-h-0 flex-1 flex-col"
        >
          <SwipeStage
            cards={places.slice(answers.length, answers.length + 2)}
            labels={LABELS}
            direction={direction}
            drift={drift}
            canUndo={answers.length > 0}
            onSwipe={swipe}
            onUndo={undo}
            onOpenDetails={openDetails}
          />
        </section>
      </TogetherScreen>

      <ItineraryDetailSheet
        apiKeys={{}}
        canLookUpFares={false}
        card={isDetailOpen ? current.card : null}
        source="deck"
        hideFlight={!current.hasFlight}
        onClose={closeDetails}
        footer={() => (
          <footer
            className="flex shrink-0 gap-2 px-4 py-3"
            style={{
              background: "var(--bg-cell)",
              borderTop: "1px solid var(--separator)",
              paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
            }}
          >
            {([false, true] as const).map((yes) => (
              <button
                key={String(yes)}
                type="button"
                onClick={() => {
                  closeDetails();
                  swipe(yes ? "right" : "left");
                }}
                className={`apple-btn flex-1 ${yes ? "apple-btn--prominent" : "apple-btn--outline"}`}
              >
                {yes ? LABELS.right : LABELS.left}
              </button>
            ))}
          </footer>
        )}
      />
    </>
  );
}

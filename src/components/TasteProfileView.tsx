"use client";

import React, { useState } from "react";
import type { LearnedTasteProfile } from "@/types/travel";
import type { TasteInsights } from "@/lib/preferences/engine";

interface TasteProfileViewProps {
  tasteProfile: LearnedTasteProfile;
  tasteInsights: TasteInsights;
  onResetTaste: () => void;
}

const count = (value: number, one: string, many: string) =>
  `${value} ${value === 1 ? one : many}`;

function Row({ label, words }: { label: string; words: string[] }) {
  return (
    <div className="border-t border-[var(--separator)] py-3">
      <dt className="t-footnote t-secondary">{label}</dt>
      <dd className="t-title-3">{words.join(", ")}</dd>
    </div>
  );
}

/** What Drift has learned from the swipes, in words. It shows no more certainty than there is. */
export function TasteProfileView({
  tasteProfile,
  tasteInsights,
  onResetTaste,
}: TasteProfileViewProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const { totalSwipes, rightSwipes, leftSwipes } = tasteProfile;
  const rows = [
    { label: "You like more", words: tasteInsights.liked.slice(0, 4) },
    { label: "You like less", words: tasteInsights.avoided.slice(0, 4) },
    { label: "Climate", words: tasteInsights.climates.slice(0, 2) },
    { label: "Pace", words: tasteInsights.paces.slice(0, 1) },
    {
      label: "Your reasons to pass",
      words: tasteInsights.reasons.map(({ label, count: times }) => `${label} (${times})`),
    },
  ].filter(({ words }) => words.length > 0);

  return (
    <section aria-label="Taste" className="space-y-5">
      <div>
        <h2 className="t-title-1">Taste</h2>
        <p className="t-body max-w-[46ch]">
          {totalSwipes === 0
            ? "Nothing yet. Swipe a few trips, and what you save comes up more often."
            : `From ${count(totalSwipes, "swipe", "swipes")}: ${rightSwipes} saved, ${leftSwipes} passed. ${
                rightSwipes === 0
                  ? "Save one you like, so Drift has something to go by."
                  : totalSwipes < 10
                    ? "That is only a first idea."
                    : "Trips like the ones you save come first."
              }`}
        </p>
      </div>

      {rows.length > 0 && (
        <dl className="border-b border-[var(--separator)]">
          {rows.map((row) => (
            <Row key={row.label} {...row} />
          ))}
        </dl>
      )}

      {totalSwipes > 0 &&
        (isConfirming ? (
          <div role="alert" className="space-y-3">
            <p className="t-body max-w-[46ch]">
              Forget all swipes? Your saved trips stay. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setIsConfirming(false)}
                className="apple-btn apple-btn--tinted flex-1"
              >
                Keep them
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetTaste();
                  setIsConfirming(false);
                }}
                className="apple-btn apple-btn--destructive flex-1"
              >
                Forget them
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirming(true)}
            className="apple-btn apple-btn--tinted"
          >
            Start over
          </button>
        ))}
    </section>
  );
}

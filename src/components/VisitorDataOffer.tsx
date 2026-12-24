"use client";

import React, { useState } from "react";

interface VisitorDataOfferProps {
  tripCount: number;
  hasCountries?: boolean;
  /** Returns false if the browser refused to store the data. */
  onAdd: () => boolean;
  /** Offers to hide the question. It stays available in Profile → Advanced. */
  onLater?: () => void;
}

/** Asks instead of assuming: on a shared computer, the visitor may have been someone else. */
export function VisitorDataOffer({
  tripCount,
  hasCountries,
  onAdd,
  onLater,
}: VisitorDataOfferProps) {
  const [hasFailed, setHasFailed] = useState(false);

  const what =
    tripCount === 0
      ? `Your taste profile${hasCountries ? ", marked countries" : ""} and trip settings`
      : tripCount === 1
        ? "1 trip"
        : `${tripCount} trips`;

  return (
    <section
      aria-label="Data from before you signed in"
      className="apple-card p-4 space-y-3"
    >
      <p className="t-subhead">
        {what} from before you signed in {tripCount === 1 ? "is" : "are"} still in
        this browser. If {tripCount === 1 ? "it is" : "they are"} yours, you can
        add {tripCount === 1 ? "it" : "them"} to your account.
        {hasCountries && tripCount > 0 && " Your marked countries come along."}
      </p>
      {hasFailed && (
        <p
          role="alert"
          className="t-footnote font-medium"
          style={{ color: "var(--red-text)" }}
        >
          This browser could not store them, so nothing was changed.
        </p>
      )}
      <div className="flex flex-wrap gap-2.5">
        {onLater && (
          <button
            type="button"
            onClick={onLater}
            className="apple-btn apple-btn--tinted flex-1"
          >
            Not Now
          </button>
        )}
        <button
          type="button"
          onClick={() => setHasFailed(!onAdd())}
          className="apple-btn apple-btn--prominent flex-1"
        >
          Add to Account
        </button>
      </div>
    </section>
  );
}

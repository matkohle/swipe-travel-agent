"use client";

import React, { useState } from "react";
import { AirportPicker } from "@/components/AirportPicker";
import type { Departure } from "@/lib/together/places";

/** "Where do you fly from?", which can be left empty. */
export function DepartureQuestion({
  initial,
  submitLabel,
  skipLabel,
  isInitiallyOpen,
  onSubmit,
}: {
  initial: Departure | null;
  submitLabel: string;
  /** What the button says while there is no city. */
  skipLabel: string;
  /** Puts the cursor in the field, when the person asked for it. */
  isInitiallyOpen?: boolean;
  onSubmit: (departure: Departure | null) => void;
}) {
  const [departure, setDeparture] = useState(initial);
  const [isUnclear, setIsUnclear] = useState(false);

  return (
    <form
      className="max-w-[480px] space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        // Typed text without a chosen airport must not be dropped silently.
        if (e.currentTarget.querySelector("[data-unresolved]")) setIsUnclear(true);
        else onSubmit(departure);
      }}
    >
      <div>
        <p className="t-title-3">Where do you fly from?</p>
        <p className="t-footnote t-secondary">Then prices include the flight. You can add it later.</p>
      </div>
      <AirportPicker
        label="Departure city or airport code"
        isInitiallyOpen={isInitiallyOpen}
        value={departure ?? undefined}
        onChange={({ city, iata, defaultCurrency }) => {
          setIsUnclear(false);
          setDeparture({ city, iata, currency: defaultCurrency });
        }}
      />
      {isUnclear && (
        <p role="alert" className="t-footnote font-semibold">
          Pick an airport from the list, or clear the field.
        </p>
      )}
      <button type="submit" className="apple-btn apple-btn--prominent w-full">
        {departure ? submitLabel : skipLabel}
      </button>
    </form>
  );
}

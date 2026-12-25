"use client";

import React, { useId, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { PlacePhoto } from "@/components/PlacePhoto";
import { describeNights, formatTripDates, getTripPrice } from "@/components/cardHelpers";
import { generateDiscoverFeed } from "@/lib/demo/offlineData";
import {
  MIN_BUDGET,
  TRIP_KIND_LABELS,
  TripKindSchema,
  type ItineraryCard,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

const RESULTS = 3;

/** A very basic search for people who are not signed in: built-in places, estimated prices. */
export function QuickLook({
  brief,
  origin,
  onOrigin,
  onSignIn,
}: {
  brief: TripBrief;
  origin: { city: string; iata: string };
  onOrigin: (airport: { city: string; iata: string }) => void;
  onSignIn: () => void;
}) {
  const id = useId();
  const [budget, setBudget] = useState(String(brief.totalBudget ?? ""));
  const [kind, setKind] = useState<TripKind | null>(null);
  const [cards, setCards] = useState<ItineraryCard[] | null>(null);

  const look = (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(budget);
    setCards(
      generateDiscoverFeed({
        brief: {
          ...brief,
          originCity: origin.city,
          originIata: origin.iata,
          totalBudget: amount >= MIN_BUDGET ? amount : undefined,
          tripKinds: kind ? [kind] : [],
        },
        filter: kind ?? "for-you",
      }).slice(0, RESULTS)
    );
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mt-14 sm:mt-16 space-y-4">
      <div className="text-center">
        <h2 id={`${id}-title`} className="t-title-1">
          Have a quick look first
        </h2>
        <p className="t-subhead t-secondary mt-1">
          Three ideas with estimated prices, without signing in.
        </p>
      </div>

      <form onSubmit={look} className="apple-card mx-auto max-w-[560px] space-y-3.5 !rounded-[28px] p-5">
        <AirportPicker
          label="Departure city or airport code"
          value={origin}
          onChange={({ city, iata }) => {
            onOrigin({ city, iata });
            // Ideas from the airport before would be wrong now.
            setCards(null);
          }}
        />
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${id}-budget`} className="t-subhead font-medium">
            Budget for {brief.travelers} people, {brief.flexibleDays} nights
          </label>
          <span className="flex items-center gap-1.5 t-headline">
            €
            <input
              id={`${id}-budget`}
              type="number"
              inputMode="numeric"
              min={MIN_BUDGET}
              step={50}
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              className="min-h-[44px] w-[104px] rounded-[12px] px-3 text-right tabular-nums outline-none"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            />
          </span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of trip">
          {TripKindSchema.options.slice(0, 6).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(kind === option ? null : option)}
              className="min-h-[44px] rounded-full px-3.5 t-footnote font-medium cursor-pointer"
              style={{
                background: kind === option ? "var(--ink)" : "var(--fill-2)",
                color: kind === option ? "var(--on-ink)" : "var(--label)",
              }}
            >
              {TRIP_KIND_LABELS[option]}
            </button>
          ))}
        </div>
        <button type="submit" className="apple-btn apple-btn--ink w-full">
          <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Show three ideas
        </button>
      </form>

      {cards && (
        <div aria-live="polite" className="space-y-4">
          <ul className="grid gap-4 md:grid-cols-3">
            {cards.map((card) => (
              <li key={card.id}>
                <PlacePhoto
                  card={card}
                  width={1280}
                  className="aspect-[4/3] w-full rounded-[24px] md:aspect-square"
                />
                <p className="mt-2.5 flex justify-between gap-3 t-title-3 tabular-nums">
                  <span className="truncate">{card.destinationCity}</span>
                  <span>{getTripPrice(card).label}</span>
                </p>
                <p className="t-subhead t-secondary">
                  {formatTripDates(card.resolvedStartDate, card.resolvedEndDate)}, flight +{" "}
                  {describeNights(card.stay.nights)}, estimated
                </p>
                <p className="mt-1 t-subhead">{card.tagline}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="t-subhead t-secondary">
              Sign in to check real prices, see the plan, save trips and swipe on.
            </p>
            <button type="button" onClick={onSignIn} className="apple-btn apple-btn--prominent">
              Sign in
              <ArrowRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

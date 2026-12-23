"use client";

import React, { useId, useState } from "react";
import { Route } from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { StepperRow } from "@/components/StepperRow";
import { AIRPORTS } from "@/lib/constants/airports";
import { addDays } from "@/lib/stopover/plan";
import {
  CurrencySchema,
  MAX_BUDGET,
  MIN_BUDGET,
  StopoverRequestSchema,
  type Place,
  type StopoverRequest,
  type TripBrief,
} from "@/types/travel";

interface StopoverFormProps {
  brief: TripBrief;
  isDemo: boolean;
  onSubmit: (request: StopoverRequest) => void;
}

const MIN_NIGHTS = 3;
const MAX_NIGHTS = 21;
const MAX_STOPOVER_NIGHTS = 10;
const MAX_TRAVELERS = 9;
const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "1px solid var(--separator)",
};
const DIVIDER_STYLE = { borderTop: "1px solid var(--separator)" };
const INPUT_STYLE = { background: "var(--fill-2)", color: "var(--label)" };

function findPlace(iata?: string): Place | undefined {
  const airport = AIRPORTS.find((option) => option.iata === iata);
  return (
    airport && {
      iata: airport.iata,
      city: airport.city,
      country: airport.country,
    }
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="px-4 pb-1.5 t-footnote font-semibold t-secondary"
      >
        {title}
      </h2>
      <div className="rounded-[var(--radius-lg)] overflow-hidden" style={CELL_STYLE}>
        {children}
      </div>
    </section>
  );
}

export function StopoverForm({ brief, isDemo, onSubmit }: StopoverFormProps) {
  const budgetId = useId();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [origin, setOrigin] = useState(() => findPlace(brief.originIata));
  const [destination, setDestination] = useState(() =>
    findPlace(brief.destinationIata)
  );
  const [startDate, setStartDate] = useState(() =>
    brief.startDate && brief.startDate > today
      ? brief.startDate
      : addDays(today, 60)
  );
  const [totalNights, setTotalNights] = useState(() =>
    Math.min(MAX_NIGHTS, Math.max(MIN_NIGHTS, brief.flexibleDays))
  );
  const [minNights, setMinNights] = useState(brief.minStopoverNights ?? 1);
  const [maxNights, setMaxNights] = useState(brief.maxStopoverNights ?? 4);
  const [travelers, setTravelers] = useState(() =>
    Math.min(MAX_TRAVELERS, brief.travelers)
  );
  const [currency, setCurrency] = useState(brief.currency);
  const [budgetText, setBudgetText] = useState(String(brief.totalBudget ?? ""));
  const [error, setError] = useState<string | null>(null);

  // The destination always keeps at least one night.
  const longestStopover = Math.min(MAX_STOPOVER_NIGHTS, totalNights - 1);
  const maxStopoverNights = Math.min(maxNights, longestStopover);
  const minStopoverNights = Math.min(minNights, maxStopoverNights);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const unclearCity = document.querySelector<HTMLElement>("[data-unresolved]");
    if (unclearCity) return unclearCity.focus();
    if (!origin || !destination) {
      setError("Choose where you start and where you want to go.");
      return;
    }
    const totalBudget = budgetText.trim() ? Number(budgetText) : undefined;
    if (
      totalBudget !== undefined &&
      !(totalBudget >= MIN_BUDGET && totalBudget <= MAX_BUDGET)
    ) {
      setError(`Enter a budget between ${MIN_BUDGET} and 50,000, or leave it empty.`);
      return;
    }
    if (!startDate || startDate < today) {
      setError("Choose a departure date in the future.");
      return;
    }
    const parsed = StopoverRequestSchema.safeParse({
      origin,
      destination,
      startDate,
      totalNights,
      travelers,
      totalBudget,
      currency,
      minStopoverNights,
      maxStopoverNights,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }
    setError(null);
    onSubmit(parsed.data);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-[640px] space-y-5"
      noValidate
    >
      <header>
        <h1 className="t-title-2 font-bold leading-snug">
          Add a stop on the way.
        </h1>
        <p className="t-subhead t-secondary mt-1 max-w-[52ch]">
          Drift compares the normal round trip with trips that stop for a few
          days in between, including what the extra nights cost.
        </p>
      </header>

      <Section title="From">
        <div className="p-3.5">
          <AirportPicker
            label="Departure city or airport code"
            value={origin}
            onChange={(airport) => setOrigin(findPlace(airport.iata))}
          />
        </div>
      </Section>

      <Section title="To">
        <div className="p-3.5">
          <AirportPicker
            label="Destination city or airport code"
            value={destination}
            onChange={(airport) => setDestination(findPlace(airport.iata))}
            quickPicks={["BKK", "SIN", "HND", "JFK"]}
          />
        </div>
      </Section>

      <Section title="Dates & Travelers">
        <label className="px-3.5 py-3 flex items-center justify-between gap-3">
          <span className="t-subhead font-medium">Departure date</span>
          <input
            type="date"
            min={today}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="min-h-[44px] rounded-[var(--radius-sm)] px-3 t-subhead outline-none"
            style={INPUT_STYLE}
          />
        </label>
        <StepperRow
          title="Nights in total"
          hint={
            startDate
              ? `Back on ${new Date(
                  `${addDays(startDate, totalNights)}T12:00:00Z`
                ).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
              : `${MIN_NIGHTS} to ${MAX_NIGHTS} nights`
          }
          value={totalNights}
          min={MIN_NIGHTS}
          max={MAX_NIGHTS}
          onChange={setTotalNights}
        />
        <StepperRow
          title="Travelers"
          hint={`1 to ${MAX_TRAVELERS} guests`}
          value={travelers}
          min={1}
          max={MAX_TRAVELERS}
          onChange={setTravelers}
        />
      </Section>

      <Section title="Stopover length">
        <StepperRow
          title="Minimum nights"
          hint="Shortest stop you would enjoy"
          value={minStopoverNights}
          min={1}
          max={maxStopoverNights}
          hasDivider={false}
          onChange={setMinNights}
        />
        <StepperRow
          title="Maximum nights"
          hint="The rest stays for your destination"
          value={maxStopoverNights}
          min={minStopoverNights}
          max={longestStopover}
          onChange={setMaxNights}
        />
      </Section>

      <Section title="Budget, optional">
        <div className="px-3.5 py-3 flex items-center justify-between gap-3">
          <span className="t-subhead font-medium">Currency</span>
          <div className="apple-segmented" role="group" aria-label="Trip currency">
            {CurrencySchema.options.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={currency === option}
                onClick={() => setCurrency(option)}
                className="apple-segmented-btn tabular-nums"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div
          className="px-3.5 py-3 flex items-center justify-between gap-3"
          style={DIVIDER_STYLE}
        >
          <label htmlFor={budgetId}>
            <span className="t-subhead font-medium block">Max total spend</span>
            <span className="t-caption-1 t-secondary block">
              Flights + all stays
            </span>
          </label>
          <input
            id={budgetId}
            type="number"
            min={MIN_BUDGET}
            max={MAX_BUDGET}
            step={50}
            placeholder="No limit"
            inputMode="numeric"
            value={budgetText}
            onChange={(e) => setBudgetText(e.target.value)}
            className="min-h-[44px] w-[118px] rounded-[var(--radius-sm)] px-3 text-right t-headline tabular-nums outline-none"
            style={INPUT_STYLE}
          />
        </div>
      </Section>

      {error && (
        <p
          role="alert"
          className="px-4 t-footnote font-medium"
          style={{ color: "var(--red-text)" }}
        >
          {error}
        </p>
      )}

      <div className="space-y-2">
        <button type="submit" className="apple-btn apple-btn--prominent w-full">
          <Route className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
          <span>Compare Stopovers</span>
        </button>
        <p className="t-caption-1 t-secondary text-center">
          {isDemo
            ? "Prices are estimates from distance, season and city, not checked fares."
            : "Uses up to 14 searches from your travel data key."}
        </p>
      </div>
    </form>
  );
}

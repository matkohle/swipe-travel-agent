"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { ExactDates } from "@/components/ExactDates";
import type { AirportOption } from "@/lib/constants/airports";
import { nearbyAirports } from "@/lib/preferences/nearbyAirports";
import {
  DEFAULT_WINDOW,
  describeWhen,
  findDateProblem,
  getTravelWindows,
  isoDateFromToday,
} from "@/lib/preferences/tripDates";
import {
  TRIP_KIND_LABELS,
  TripKindSchema,
  formatMoney,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

export type StartStep = 0 | 1 | 2;

interface StartFlowProps {
  brief: TripBrief;
  step: StartStep;
  onStep: (step: StartStep) => void;
  /** Keeps what was chosen so far, without searching yet. */
  onChange: (brief: TripBrief) => void;
  onDone: (brief: TripBrief) => void;
  /** Opens people, days and budget. */
  onEditExtras: () => void;
}

const QUESTIONS = ["Where from?", "When?", "What kind of trip?"];
const NEARBY_COUNT = 6;

function Choice({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[50px] w-full items-center justify-between gap-3 border-b text-left t-title-2 cursor-pointer hover:bg-[var(--fill-2)] active:bg-[var(--fill-2)]"
      style={{ borderColor: "var(--separator)" }}
    >
      {children}
    </button>
  );
}

/** Three questions, one tap each. The third tap opens the deck. */
export function StartFlow({
  brief,
  step,
  onStep,
  onChange,
  onDone,
  onEditExtras,
}: StartFlowProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);
  const [isSearching, setIsSearching] = useState(false);
  // Dates that came with a shared round are shown, not asked for again.
  const [isExact, setIsExact] = useState(brief.timeframeMode === "exact");
  const [airports] = useState(() =>
    nearbyAirports(
      Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
      NEARBY_COUNT
    )
  );

  useEffect(() => {
    if (!isFirstRender.current) headingRef.current?.focus();
    isFirstRender.current = false;
  }, [step]);

  const chooseAirport = (airport: AirportOption) => {
    onChange({
      ...brief,
      originCity: airport.city,
      originIata: airport.iata,
      // Someone who starts in London thinks in pounds. A budget keeps its currency.
      ...(brief.totalBudget === undefined
        ? { currency: airport.defaultCurrency }
        : {}),
    });
    setIsSearching(false);
    onStep(1);
  };
  const chooseWindow = (flexibleWindow: string) => {
    onChange({ ...brief, timeframeMode: "flexible", flexibleWindow });
    setIsExact(false);
    onStep(2);
  };
  const chooseKind = (kind?: TripKind) =>
    onDone({ ...brief, tripKinds: kind ? [kind] : [] });

  const openExactDates = () => {
    setIsExact(true);
    onChange({
      ...brief,
      startDate: brief.startDate ?? isoDateFromToday(30),
      endDate: brief.endDate ?? isoDateFromToday(30 + brief.flexibleDays),
    });
  };

  const people = brief.travelers === 1 ? "1 person" : `${brief.travelers} people`;
  const length =
    brief.timeframeMode === "exact"
      ? `, ${describeWhen(brief)}`
      : `, ${brief.flexibleDays} nights`;
  const budget =
    brief.totalBudget === undefined
      ? "no budget"
      : `up to ${formatMoney(brief.totalBudget, brief.currency)}`;

  return (
    <section
      aria-label="Start"
      className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-4 pb-4 min-[900px]:justify-center"
    >
      <div className="flex min-h-[44px] items-center justify-between">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => onStep((step - 1) as StartStep)}
            className="flex min-h-[44px] items-center gap-1.5 t-subhead font-semibold cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
            Back
          </button>
        ) : (
          <span />
        )}
        <span className="t-subhead font-semibold tabular-nums">{step + 1} of 3</span>
      </div>

      <h1 ref={headingRef} tabIndex={-1} className="t-poster mt-1 mb-4 outline-none">
        {QUESTIONS[step]}
      </h1>
      {step === 0 && !isSearching && (
        <p className="-mt-2 mb-3 t-subhead font-medium">
          Three taps, then swipe through trips with honest price estimates. No
          account.
        </p>
      )}

      {step === 0 &&
        (isSearching ? (
          <div className="space-y-3">
            <AirportPicker
              label="City or airport code"
              isInitiallyOpen
              onChange={chooseAirport}
            />
            <button
              type="button"
              onClick={() => setIsSearching(false)}
              className="apple-btn apple-btn--tinted"
            >
              Show the short list
            </button>
          </div>
        ) : (
          <div>
            {airports.map((airport) => (
              <Choice key={airport.iata} onClick={() => chooseAirport(airport)}>
                <span className="truncate">{airport.city}</span>
                <span className="t-subhead font-medium">{airport.iata}</span>
              </Choice>
            ))}
            <Choice onClick={() => setIsSearching(true)}>Another city</Choice>
          </div>
        ))}

      {step === 1 &&
        (isExact ? (
          <div className="space-y-3">
            <ExactDates
              startDate={brief.startDate}
              endDate={brief.endDate}
              onChange={(dates) => onChange({ ...brief, ...dates })}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsExact(false)}
                className="apple-btn apple-btn--tinted flex-1"
              >
                I am flexible
              </button>
              <button
                type="button"
                disabled={findDateProblem(brief.startDate, brief.endDate) !== null}
                onClick={() => {
                  onChange({ ...brief, timeframeMode: "exact" });
                  onStep(2);
                }}
                className="apple-btn apple-btn--prominent flex-1 disabled:opacity-40"
              >
                Use these dates
              </button>
            </div>
          </div>
        ) : (
          <div>
            <Choice onClick={() => chooseWindow(DEFAULT_WINDOW)}>In the next 3 months</Choice>
            <div className="grid grid-cols-2 gap-x-5">
              {getTravelWindows()
                .filter((option) => option !== DEFAULT_WINDOW)
                .map((option) => (
                  <Choice key={option} onClick={() => chooseWindow(option)}>
                    {option}
                  </Choice>
                ))}
              <Choice onClick={openExactDates}>Exact dates</Choice>
            </div>
          </div>
        ))}

      {step === 2 && (
        <>
          <div className="grid grid-cols-2 gap-x-5">
            {TripKindSchema.options.map((kind) => (
              <Choice key={kind} onClick={() => chooseKind(kind)}>
                {kind === "nature" ? "Nature" : TRIP_KIND_LABELS[kind]}
              </Choice>
            ))}
          </div>
          <Choice onClick={() => chooseKind()}>Surprise me</Choice>
          <button
            type="button"
            onClick={onEditExtras}
            className="mt-4 flex min-h-[44px] items-center justify-between gap-3 text-left t-subhead cursor-pointer"
          >
            <span>
              For {people}
              {length}, {budget}
            </span>
            <span className="font-semibold underline underline-offset-4">Change</span>
          </button>
        </>
      )}
    </section>
  );
}

"use client";

import React, { useEffect, useId, useState } from "react";
import { Check, X } from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { ExactDates } from "@/components/ExactDates";
import { OnlyNewSwitch } from "@/components/OnlyNewSwitch";
import { useSheetFocus } from "@/components/useSheetFocus";
import { StepperRow } from "@/components/StepperRow";
import {
  DEFAULT_WINDOW,
  findDateProblem,
  getTravelWindows,
  isoDateFromToday,
} from "@/lib/preferences/tripDates";
import {
  CurrencySchema,
  MAX_BUDGET,
  MIN_BUDGET,
  REGION_LABELS,
  RegionPreferenceSchema,
  TRIP_KIND_LABELS,
  TripKindSchema,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

interface TripBriefFormProps {
  initialBrief: TripBrief;
  initialOnlyNew: boolean;
  hasMarkedCountries: boolean;
  onSubmit: (brief: TripBrief, onlyNew: boolean) => void | Promise<void>;
  onClose: () => void;
  onOpenStopover: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-2.5">
      <h3 id={id} className="t-title-3">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Chip({
  label,
  isActive,
  onClick,
  children,
}: {
  /** The full words, where the chip shows short ones. */
  label?: string;
  isActive: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isActive}
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] px-3.5 t-subhead font-medium cursor-pointer"
      style={{
        background: isActive ? "var(--accent-fill)" : "var(--fill-2)",
        color: isActive ? "#ffffff" : "var(--label)",
      }}
    >
      {isActive && <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Everything about a search in one sheet. Only the start flow's three questions matter. */
export function TripBriefForm({
  initialBrief,
  initialOnlyNew,
  hasMarkedCountries,
  onSubmit,
  onClose,
  onOpenStopover,
}: TripBriefFormProps) {
  const id = useId();
  const closeRef = useSheetFocus<HTMLButtonElement>();
  const [draft, setDraft] = useState<TripBrief>(initialBrief);
  const [onlyNew, setOnlyNew] = useState(initialOnlyNew);
  const [budgetText, setBudgetText] = useState(String(initialBrief.totalBudget ?? ""));
  const change = (changes: Partial<TripBrief>) =>
    setDraft((prev) => ({ ...prev, ...changes }));

  // An open airport list handles Escape itself, so this only closes the sheet.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const totalBudget = budgetText.trim() ? Number(budgetText) : undefined;
  const hasBudgetProblem =
    totalBudget !== undefined &&
    !(totalBudget >= MIN_BUDGET && totalBudget <= MAX_BUDGET);
  const isExact = draft.timeframeMode === "exact";
  const hasDateProblem =
    isExact && findDateProblem(draft.startDate, draft.endDate) !== null;

  // A search from last month can hold a window that is no longer offered.
  const windows = [
    ...new Set([...getTravelWindows(), initialBrief.flexibleWindow]),
  ];

  const toggleKind = (kind: TripKind) =>
    change({
      tripKinds: draft.tripKinds.includes(kind)
        ? draft.tripKinds.filter((item) => item !== kind)
        : [...draft.tripKinds, kind],
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const unclearCity = document.querySelector<HTMLElement>("[data-unresolved]");
    if (unclearCity) return unclearCity.focus();
    if (hasDateProblem || hasBudgetProblem) return;
    void onSubmit({ ...draft, totalBudget }, onlyNew);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
    >
      <div className="fixed inset-0 bg-black/55" onClick={onClose} aria-hidden="true" />
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative z-10 flex max-h-[94dvh] w-full max-w-[620px] flex-col"
        style={{ background: "var(--bg-cell)", color: "var(--label)" }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 pl-4 pr-2 pt-2">
          <h2 id={`${id}-title`} className="t-title-1">
            Your search
          </h2>
          <button
            type="button"
            onClick={onClose}
            ref={closeRef}
            aria-label="Close without changes"
            className="flex h-[48px] w-[48px] items-center justify-center -outline-offset-4 cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto px-4 pb-6 pt-3">
          <Section title="From">
            <AirportPicker
              label="Departure city or airport code"
              value={{ city: draft.originCity, iata: draft.originIata }}
              onChange={({ city, iata }) =>
                change({ originCity: city, originIata: iata })
              }
            />
          </Section>

          <Section title="When">
            <div className="flex flex-wrap gap-2">
              {windows.map((option) => (
                <Chip
                  key={option}
                  label={option}
                  isActive={!isExact && draft.flexibleWindow === option}
                  onClick={() =>
                    change({ timeframeMode: "flexible", flexibleWindow: option })
                  }
                >
                  {option === DEFAULT_WINDOW ? "Next 3 months" : option.slice(0, 3)}
                </Chip>
              ))}
              <Chip
                isActive={isExact}
                onClick={() =>
                  change({
                    timeframeMode: "exact",
                    startDate: draft.startDate ?? isoDateFromToday(30),
                    endDate:
                      draft.endDate ?? isoDateFromToday(30 + draft.flexibleDays),
                  })
                }
              >
                Exact dates
              </Chip>
            </div>
            <div className="-mx-3.5">
            {isExact ? (
              <div className="px-3.5">
              <ExactDates
                startDate={draft.startDate}
                endDate={draft.endDate}
                onChange={change}
              />
              </div>
            ) : (
              <StepperRow
                title="Nights"
                hint="2 to 21"
                value={draft.flexibleDays}
                min={2}
                max={21}
                hasDivider={false}
                onChange={(flexibleDays) => change({ flexibleDays })}
              />
            )}
            <StepperRow
              title="People"
              hint="1 to 10"
              value={draft.travelers}
              min={1}
              max={10}
              hasDivider={false}
              onChange={(travelers) => change({ travelers })}
            />
            </div>
          </Section>

          <Section title="Kind of trip">
            <div className="flex flex-wrap gap-2">
              {TripKindSchema.options.map((kind) => (
                <Chip
                  key={kind}
                  isActive={draft.tripKinds.includes(kind)}
                  onClick={() => toggleKind(kind)}
                >
                  {TRIP_KIND_LABELS[kind]}
                </Chip>
              ))}
            </div>
            <p className="t-footnote t-secondary">
              {draft.tripKinds.length === 0
                ? "None chosen, so anything can come up."
                : "These come first in the deck."}
            </p>
          </Section>

          <Section title="Budget, optional">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={MIN_BUDGET}
                max={MAX_BUDGET}
                step={50}
                value={budgetText}
                onChange={(e) => setBudgetText(e.target.value)}
                placeholder="No limit"
                aria-label="Budget for the whole trip and everyone"
                aria-describedby={`${id}-budget-hint`}
                aria-invalid={hasBudgetProblem}
                className="min-h-[44px] w-[132px] rounded-[var(--radius-sm)] px-3 t-headline tabular-nums placeholder:text-[var(--placeholder)]"
                style={{ background: "var(--fill-2)", color: "var(--label)" }}
              />
              <div className="apple-segmented" role="group" aria-label="Currency">
                {CurrencySchema.options.map((currency) => (
                  <button
                    key={currency}
                    type="button"
                    aria-pressed={draft.currency === currency}
                    onClick={() => change({ currency })}
                    className="apple-segmented-btn"
                  >
                    {currency}
                  </button>
                ))}
              </div>
            </div>
            <p
              id={`${id}-budget-hint`}
              role={hasBudgetProblem ? "alert" : undefined}
              className={`t-footnote ${hasBudgetProblem ? "font-semibold" : "t-secondary"}`}
              style={hasBudgetProblem ? { color: "var(--red-text)" } : undefined}
            >
              {hasBudgetProblem
                ? `Enter ${MIN_BUDGET} to 50,000, or leave it empty.`
                : "For everyone together. It sorts the trips and never changes a price."}
            </p>
          </Section>

          <Section title="Part of the world">
            <div className="flex flex-wrap gap-2">
              {RegionPreferenceSchema.options.map((region) => (
                <Chip
                  key={region}
                  isActive={draft.preferredRegion === region}
                  onClick={() => change({ preferredRegion: region })}
                >
                  {region === "anywhere" ? "Anywhere" : REGION_LABELS[region]}
                </Chip>
              ))}
            </div>
          </Section>

          <OnlyNewSwitch isOn={onlyNew} onChange={setOnlyNew} hasMarked={hasMarkedCountries} />

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="t-title-3">Things to do</h3>
              <p className="t-footnote t-secondary">Tours and visits in the day plan</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.includeActivities}
              aria-label="Include things to do"
              onClick={() => change({ includeActivities: !draft.includeActivities })}
              className="apple-switch"
            />
          </div>

          <button
            type="button"
            onClick={onOpenStopover}
            className="flex min-h-[44px] w-full items-center border-t pt-4 text-left t-subhead cursor-pointer"
            style={{ borderColor: "var(--separator)" }}
          >
            <span>
              Know where you are going?{" "}
              <span className="font-semibold underline underline-offset-4">
                Add a stopover on the way
              </span>
            </span>
          </button>
        </div>

        <div
          className="shrink-0 border-t px-4 pt-3"
          style={{
            borderColor: "var(--separator)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
          }}
        >
          <button
            type="submit"
            disabled={hasDateProblem || hasBudgetProblem}
            className="apple-btn apple-btn--prominent w-full disabled:opacity-40"
          >
            Show trips
          </button>
        </div>
      </form>
    </div>
  );
}

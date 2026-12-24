"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  Sparkles,
  X,
} from "lucide-react";
import {
  Currency,
  REGION_LABELS,
  RegionPreference,
  TRIP_KIND_LABELS,
  TripBrief,
  TripKind,
  TripKindSchema,
  formatMoney,
} from "@/types/travel";
import type { AirportOption } from "@/lib/constants/airports";
import { AirportPicker } from "@/components/AirportPicker";
import { DriftLogo } from "@/components/DriftLogo";
import { StepperRow } from "@/components/StepperRow";

interface TripBriefFormProps {
  mode: "onboarding" | "modal";
  embedded?: boolean;
  initialBrief: TripBrief;
  isSubmitting?: boolean;
  onSubmit: (brief: TripBrief) => void | Promise<void>;
  onClose?: () => void;
}

const CURRENCIES: Currency[] = ["EUR", "USD", "GBP", "CNY"];
const REGIONS = Object.keys(REGION_LABELS) as RegionPreference[];
const DEFAULT_BUDGET = 1800;

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysIso(baseDate: Date, offsetDays: number): string {
  const next = new Date(baseDate);
  next.setDate(next.getDate() + offsetDays);
  return toIsoDate(next);
}

function getUpcomingMonthLabels(): string[] {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-US", { month: "long" });
  const labels: string[] = [];
  for (let i = 1; i <= 11; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    labels.push(formatter.format(d));
  }
  return labels;
}

export function TripBriefForm({
  mode,
  embedded = false,
  initialBrief,
  isSubmitting = false,
  onSubmit,
  onClose,
}: TripBriefFormProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);

  const [draft, setDraft] = useState<TripBrief>(initialBrief);
  const [budgetText, setBudgetText] = useState<string>(
    String(initialBrief.totalBudget ?? DEFAULT_BUDGET)
  );
  const [upcomingMonths] = useState<string[]>(() =>
    typeof window === "undefined"
      ? ["May", "June", "July", "August"]
      : getUpcomingMonthLabels()
  );
  const [todayIso] = useState<string>(() =>
    typeof window === "undefined" ? "" : toIsoDate(new Date())
  );

  // An open airport list handles Escape itself, so this only closes the modal.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mode === "modal" && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mode, onClose]);

  const flexibleWindowOptions = useMemo(
    () => ["Next 3 months", "Next month", ...upcomingMonths],
    [upcomingMonths]
  );

  const dateValidationError = useMemo(() => {
    if (draft.timeframeMode !== "exact") return null;
    if (!draft.startDate || !draft.endDate) {
      return "Choose both a departure and return date.";
    }
    if (draft.endDate <= draft.startDate) {
      return "Return date must be after departure date.";
    }
    const diffDays = Math.round(
      (new Date(draft.endDate).getTime() -
        new Date(draft.startDate).getTime()) /
        86_400_000
    );
    if (diffDays > 21) {
      return "Trips up to 21 days work best for detailed daily plans.";
    }
    return null;
  }, [draft.timeframeMode, draft.startDate, draft.endDate]);

  const effectiveDays = useMemo(() => {
    if (draft.timeframeMode === "exact" && draft.startDate && draft.endDate) {
      const diff = Math.round(
        (new Date(draft.endDate).getTime() -
          new Date(draft.startDate).getTime()) /
          86_400_000
      );
      if (diff >= 1) return diff;
    }
    return draft.flexibleDays;
  }, [draft]);

  const budget = draft.totalBudget ?? DEFAULT_BUDGET;
  const perPersonEstimate = Math.round(budget / draft.travelers);
  const perDayEstimate = Math.round(budget / Math.max(1, effectiveDays));

  const handleSelectAirport = (option: AirportOption) => {
    setDraft((prev) => ({
      ...prev,
      originCity: option.city,
      originIata: option.iata,
    }));
  };

  const handleBudgetSliderChange = (value: number) => {
    const clamped = Math.min(50000, Math.max(200, value));
    setDraft((prev) => ({ ...prev, totalBudget: clamped }));
    setBudgetText(String(clamped));
  };

  const handleBudgetInputChange = (raw: string) => {
    setBudgetText(raw);
    const parsed = Number(raw.replace(/[^\d]/g, ""));
    if (!Number.isNaN(parsed) && parsed >= 200 && parsed <= 50000) {
      setDraft((prev) => ({ ...prev, totalBudget: parsed }));
    }
  };

  const handleBudgetInputBlur = () => {
    const parsed = Number(budgetText.replace(/[^\d]/g, ""));
    const clamped = Number.isNaN(parsed)
      ? budget
      : Math.min(50000, Math.max(200, parsed));
    setDraft((prev) => ({ ...prev, totalBudget: clamped }));
    setBudgetText(String(clamped));
  };

  const handleTimeframeModeChange = (nextMode: "flexible" | "exact") => {
    setDraft((prev) => {
      if (nextMode === "exact" && (!prev.startDate || !prev.endDate)) {
        const base = new Date();
        return {
          ...prev,
          timeframeMode: "exact",
          startDate: addDaysIso(base, 21),
          endDate: addDaysIso(base, 21 + prev.flexibleDays),
        };
      }
      return { ...prev, timeframeMode: nextMode };
    });
  };

  const toggleKind = (kind: TripKind) => {
    setDraft((prev) => ({
      ...prev,
      tripKinds: prev.tripKinds.includes(kind)
        ? prev.tripKinds.filter((item) => item !== kind)
        : [...prev.tripKinds, kind],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dateValidationError || isSubmitting) return;
    const clampedBudget = Math.min(50000, Math.max(200, budget));
    onSubmit({
      ...draft,
      totalBudget: clampedBudget,
    });
  };

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className={embedded ? "space-y-5 min-[1080px]:grid min-[1080px]:grid-cols-3 min-[1080px]:items-start min-[1080px]:gap-5 min-[1080px]:space-y-0" : "space-y-5"}>
      <div className="space-y-5">
      {/* Departure City */}
      <section aria-labelledby={`${titleId}-origin`}>
        <div className="px-4 pb-1.5 flex items-center justify-between">
          <h2
            id={`${titleId}-origin`}
            className="t-footnote font-semibold uppercase tracking-wide t-secondary"
          >
            Departure City
          </h2>
          <span className="t-caption-1 font-semibold t-accent">
            {draft.originIata}
          </span>
        </div>
        <div
          className="rounded-[22px] p-3.5"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <AirportPicker
            label="Departure city or airport code"
            value={{ city: draft.originCity, iata: draft.originIata }}
            onChange={handleSelectAirport}
            quickPicks={["MUC", "BER", "CDG", "PEK", "JFK"]}
          />
        </div>
      </section>

      {/* Total Budget */}
      <section aria-labelledby={`${titleId}-budget`}>
        <div className="px-4 pb-1.5 flex items-center justify-between gap-2">
          <h2
            id={`${titleId}-budget`}
            className="t-footnote font-semibold uppercase tracking-wide t-secondary"
          >
            Total Trip Budget
          </h2>
          <span className="t-caption-1 tabular-nums t-secondary">
            ~{formatMoney(perPersonEstimate, draft.currency)}/guest · ~
            {formatMoney(perDayEstimate, draft.currency)}/day
          </span>
        </div>
        <div
          className="rounded-[22px] overflow-hidden"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          {/* Currency Segmented Control */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <span className="t-subhead font-medium shrink-0">Currency</span>
            <div
              className="apple-segmented"
              role="group"
              aria-label="Trip currency"
            >
              {CURRENCIES.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  aria-pressed={draft.currency === cur}
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, currency: cur }))
                  }
                  className="apple-segmented-btn tabular-nums"
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div
            className="px-3.5 py-3.5 space-y-3"
            style={{ borderTop: "0.5px solid var(--separator)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="t-subhead font-medium">Max total spend</div>
                <div className="t-caption-1 t-secondary">
                  Flights + stay{draft.includeActivities ? " + activities" : ""}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor={`${titleId}-budget-input`}
                  className="visually-hidden"
                >
                  Total budget amount
                </label>
                <input
                  id={`${titleId}-budget-input`}
                  type="number"
                  min={200}
                  max={50000}
                  step={50}
                  inputMode="numeric"
                  value={budgetText}
                  onChange={(e) => handleBudgetInputChange(e.target.value)}
                  onBlur={handleBudgetInputBlur}
                  className="min-h-[44px] w-[118px] rounded-[12px] px-3 text-right t-headline tabular-nums outline-none"
                  style={{
                    background: "var(--fill-2)",
                    color: "var(--label)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${titleId}-budget-slider`}
                className="visually-hidden"
              >
                Adjust total budget slider
              </label>
              <input
                id={`${titleId}-budget-slider`}
                type="range"
                min={200}
                max={draft.currency === "CNY" ? 50000 : 12000}
                step={50}
                value={Math.min(
                  draft.currency === "CNY" ? 50000 : 12000,
                  budget
                )}
                onChange={(e) =>
                  handleBudgetSliderChange(Number(e.target.value))
                }
                className="w-full min-h-[44px] accent-[#0071ec] cursor-pointer"
              />
              <div className="flex justify-between t-caption-2 tabular-nums t-secondary">
                <span>{formatMoney(200, draft.currency)}</span>
                <span>
                  {formatMoney(
                    draft.currency === "CNY" ? 25000 : 6000,
                    draft.currency
                  )}
                </span>
                <span>
                  {formatMoney(
                    draft.currency === "CNY" ? 50000 : 12000,
                    draft.currency
                  )}
                  +
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      </div>
      <div className="space-y-5">
      {/* Timeframe & Travelers */}
      <section aria-labelledby={`${titleId}-dates`}>
        <h2
          id={`${titleId}-dates`}
          className="px-4 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
        >
          Dates & Travelers
        </h2>
        <div
          className="rounded-[22px] overflow-hidden"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          {/* Flexible vs Exact Dates */}
          <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="t-subhead font-medium">Schedule</span>
            <div
              className="apple-segmented"
              role="group"
              aria-label="Timeframe mode"
            >
              <button
                type="button"
                aria-pressed={draft.timeframeMode === "flexible"}
                onClick={() => handleTimeframeModeChange("flexible")}
                className="apple-segmented-btn"
              >
                Flexible
              </button>
              <button
                type="button"
                aria-pressed={draft.timeframeMode === "exact"}
                onClick={() => handleTimeframeModeChange("exact")}
                className="apple-segmented-btn"
              >
                Exact Dates
              </button>
            </div>
          </div>

          {draft.timeframeMode === "flexible" ? (
            <>
              <StepperRow
                title="Trip length"
                hint="2 to 21 days"
                value={draft.flexibleDays}
                min={2}
                max={21}
                unit="d"
                onChange={(flexibleDays) =>
                  setDraft((prev) => ({ ...prev, flexibleDays }))
                }
              />

              {/* Flexible Window Chips */}
              <div
                className="px-3.5 py-3"
                style={{ borderTop: "0.5px solid var(--separator)" }}
              >
                <div className="t-subhead font-medium mb-2">Travel window</div>
                <div className="flex flex-wrap gap-2">
                  {flexibleWindowOptions.map((windowOption) => {
                    const active = draft.flexibleWindow === windowOption;
                    return (
                      <button
                        key={windowOption}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            flexibleWindow: windowOption,
                          }))
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 t-footnote font-medium transition-colors cursor-pointer"
                        style={{
                          background: active
                            ? "var(--accent-fill)"
                            : "var(--fill-2)",
                          color: active ? "#ffffff" : "var(--label)",
                        }}
                      >
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        )}
                        {windowOption}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div
              className="px-3.5 py-3.5 space-y-3"
              style={{ borderTop: "0.5px solid var(--separator)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="t-caption-1 font-medium t-secondary block mb-1">
                    Departure date
                  </span>
                  <input
                    type="date"
                    min={todayIso || undefined}
                    value={draft.startDate ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] rounded-[12px] px-3 t-subhead outline-none"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  />
                </label>

                <label className="block">
                  <span className="t-caption-1 font-medium t-secondary block mb-1">
                    Return date
                  </span>
                  <input
                    type="date"
                    min={draft.startDate || todayIso || undefined}
                    value={draft.endDate ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] rounded-[12px] px-3 t-subhead outline-none"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  />
                </label>
              </div>

              {dateValidationError && (
                <p
                  role="alert"
                  className="t-footnote font-medium"
                  style={{ color: "var(--red-text)" }}
                >
                  {dateValidationError}
                </p>
              )}
            </div>
          )}

          <StepperRow
            title="Travelers"
            hint="1 to 10 guests"
            value={draft.travelers}
            min={1}
            max={10}
            onChange={(travelers) =>
              setDraft((prev) => ({ ...prev, travelers }))
            }
          />
        </div>
      </section>

      </div>
      <div className="space-y-5">
      {/* Preferred Region (Optional) */}
      <section aria-labelledby={`${titleId}-region`}>
        <h2
          id={`${titleId}-region`}
          className="px-4 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
        >
          Preferred Region · Optional
        </h2>
        <div
          className="rounded-[22px] p-3.5"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <div className="flex flex-wrap gap-2">
            {REGIONS.map((region) => {
              const active = draft.preferredRegion === region;
              return (
                <button
                  key={region}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      preferredRegion: region,
                    }))
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 t-footnote font-medium transition-colors cursor-pointer"
                  style={{
                    background: active
                      ? "var(--accent-fill)"
                      : "var(--fill-2)",
                    color: active ? "#ffffff" : "var(--label)",
                  }}
                >
                  {active && (
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                  )}
                  {REGION_LABELS[region]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Travel Style (Optional) */}
      <section aria-labelledby={`${titleId}-styles`}>
        <div className="px-4 pb-1.5 flex items-center justify-between">
          <h2
            id={`${titleId}-styles`}
            className="t-footnote font-semibold uppercase tracking-wide t-secondary"
          >
            Kind of trip · Optional
          </h2>
          {draft.tripKinds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({ ...prev, tripKinds: [] }))
              }
              className="min-h-[44px] min-w-[44px] px-2 -my-2 t-footnote font-medium cursor-pointer"
              style={{ color: "var(--accent-text)" }}
            >
              Clear ({draft.tripKinds.length})
            </button>
          )}
        </div>
        <div
          className="rounded-[22px] p-3.5"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <div className="flex flex-wrap gap-2">
            {TripKindSchema.options.map((style) => {
              const active = draft.tripKinds.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleKind(style)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 t-footnote font-medium transition-colors cursor-pointer"
                  style={{
                    background: active
                      ? "var(--accent-fill)"
                      : "var(--fill-2)",
                    color: active ? "#ffffff" : "var(--label)",
                  }}
                >
                  {active && (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                  )}
                  {TRIP_KIND_LABELS[style]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bookable Activities Toggle */}
      <section aria-labelledby={`${titleId}-extras`}>
        <h2
          id={`${titleId}-extras`}
          className="px-4 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
        >
          Experiences
        </h2>
        <div
          className="rounded-[22px] p-3.5 flex items-center justify-between gap-4"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <div className="min-w-0">
            <div className="t-subhead font-medium">
              Include Bookable Activities
            </div>
            <div className="t-caption-1 t-secondary mt-0.5">
              Curated tours and local experiences with partner booking links
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.includeActivities}
            aria-label="Include Bookable Activities"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                includeActivities: !prev.includeActivities,
              }))
            }
            className="apple-switch"
          />
        </div>
      </section>

      </div>
      </div>

      {/* Footer Actions */}
      <div className={`pt-2 flex flex-col sm:flex-row gap-3 ${embedded ? "min-[1080px]:mx-auto min-[1080px]:max-w-[420px]" : ""}`}>
        <button
          type="submit"
          disabled={Boolean(dateValidationError) || isSubmitting}
          className="apple-btn apple-btn--prominent flex-1 disabled:opacity-50"
        >
          <Sparkles className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
          <span>
            {isSubmitting ? "Finding Trips…" : "Find Trips"}
          </span>
        </button>
      </div>
    </form>
  );

  if (mode === "onboarding") {
    return (
      <div
        className={
          embedded
            ? "mx-auto w-full max-w-[640px] py-2 min-[1080px]:max-w-none min-[1080px]:py-0"
            : "min-h-dvh w-full px-4 py-8 sm:py-12"
        }
        style={
          embedded
            ? undefined
            : {
                background: "var(--bg-grouped)",
                color: "var(--label)",
                paddingTop: "calc(env(safe-area-inset-top) + 28px)",
                paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)",
              }
        }
      >
        <div className={`mx-auto max-w-[640px] ${embedded ? "min-[1080px]:max-w-none" : ""}`}>
          {/* Editorial Apple-style Onboarding Header */}
          <header className="mb-7 px-2 flex flex-col items-start gap-3">
            {!embedded && <DriftLogo size="md" animated showWordmark />}

            <h1 className="t-title-2 font-bold leading-snug">
              Swipe into your next trip.
            </h1>
            <p className="t-subhead t-secondary max-w-[52ch]">
              Say where you start, when and for how much. Drift finds trips near
              your budget, checks the real prices and learns from every swipe.
            </p>
          </header>

          {formContent}
        </div>
      </div>
    );
  }

  // Modal sheet mode
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${titleId}-modal-title`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet container */}
      <div
        ref={sheetRef}
        className="relative z-10 flex w-full max-w-[660px] max-h-[92dvh] flex-col rounded-t-[24px] sm:rounded-[24px] overflow-hidden shadow-2xl"
        style={{
          background: "var(--bg-grouped)",
          color: "var(--label)",
          transition: "transform 0.35s var(--ease-sheet)",
        }}
      >
        <div
          className="shrink-0 px-4 pt-2.5 pb-3"
          style={{
            background: "var(--bg-cell)",
            borderBottom: "0.5px solid var(--separator)",
          }}
        >
          <div className="sheet-grabber sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="apple-btn apple-btn--plain px-2 text-[1rem]"
            >
              Cancel
            </button>
            <h2
              id={`${titleId}-modal-title`}
              className="t-headline text-center truncate"
            >
              Trip Brief
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Trip Brief"
              className="flex h-[44px] w-[44px] items-center justify-center rounded-full cursor-pointer"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            >
              <X className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto px-4 py-5"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)",
          }}
        >
          {formContent}
        </div>
      </div>
    </div>
  );
}

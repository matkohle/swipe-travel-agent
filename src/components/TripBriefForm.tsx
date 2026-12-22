"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  MapPin,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  Currency,
  REGION_LABELS,
  RegionPreference,
  TRAVEL_STYLE_LABELS,
  TravelStyle,
  TripBrief,
  formatMoney,
} from "@/types/travel";
import { AirportOption, searchAirports } from "@/lib/constants/airports";

interface TripBriefFormProps {
  mode: "onboarding" | "modal";
  initialBrief: TripBrief;
  isSubmitting?: boolean;
  onSubmit: (brief: TripBrief) => void | Promise<void>;
  onLoadDemo: () => void | Promise<void>;
  onClose?: () => void;
}

const CURRENCIES: Currency[] = ["EUR", "USD", "GBP", "CNY"];
const REGIONS = Object.keys(REGION_LABELS) as RegionPreference[];
const STYLES = Object.keys(TRAVEL_STYLE_LABELS) as TravelStyle[];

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
  for (let i = 1; i <= 4; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    labels.push(formatter.format(d));
  }
  return labels;
}

export function TripBriefForm({
  mode,
  initialBrief,
  isSubmitting = false,
  onSubmit,
  onLoadDemo,
  onClose,
}: TripBriefFormProps) {
  const titleId = useId();
  const listboxId = useId();
  const airportInputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const [draft, setDraft] = useState<TripBrief>(initialBrief);
  const [airportQuery, setAirportQuery] = useState<string>(
    `${initialBrief.originCity} (${initialBrief.originIata})`
  );
  const [isAirportOpen, setIsAirportOpen] = useState(false);
  const [budgetText, setBudgetText] = useState<string>(
    String(initialBrief.totalBudget)
  );
  const [upcomingMonths] = useState<string[]>(() =>
    typeof window === "undefined"
      ? ["May", "June", "July", "August"]
      : getUpcomingMonthLabels()
  );
  const [todayIso] = useState<string>(() =>
    typeof window === "undefined" ? "" : toIsoDate(new Date())
  );

  // Escape to close dropdown first, then modal in modal mode
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isAirportOpen) {
          e.preventDefault();
          setIsAirportOpen(false);
          return;
        }
        if (mode === "modal" && onClose) {
          e.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isAirportOpen, mode, onClose]);

  const airportSuggestions = useMemo(() => {
    const cleaned = airportQuery.replace(/\s*\([A-Z]{3}\)\s*$/i, "").trim();
    const isExactCurrent =
      cleaned.toLowerCase() === draft.originCity.toLowerCase() &&
      airportQuery.includes(`(${draft.originIata})`);
    return searchAirports(isExactCurrent ? "" : cleaned, 7);
  }, [airportQuery, draft.originCity, draft.originIata]);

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

  const perPersonEstimate = Math.round(draft.totalBudget / draft.travelers);
  const perDayEstimate = Math.round(draft.totalBudget / Math.max(1, effectiveDays));

  const handleSelectAirport = (option: AirportOption) => {
    setDraft((prev) => ({
      ...prev,
      originCity: option.city,
      originIata: option.iata,
    }));
    setAirportQuery(`${option.city} (${option.iata})`);
    setIsAirportOpen(false);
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
      ? draft.totalBudget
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

  const toggleStyle = (style: TravelStyle) => {
    setDraft((prev) => {
      const exists = prev.travelStyles.includes(style);
      return {
        ...prev,
        travelStyles: exists
          ? prev.travelStyles.filter((item) => item !== style)
          : [...prev.travelStyles, style],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dateValidationError || isSubmitting) return;
    const clampedBudget = Math.min(50000, Math.max(200, draft.totalBudget));
    onSubmit({
      ...draft,
      totalBudget: clampedBudget,
    });
  };

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
          <div
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsAirportOpen(false);
                if (!airportQuery.trim()) {
                  setAirportQuery(`${draft.originCity} (${draft.originIata})`);
                }
              }
            }}
          >
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 t-secondary"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <input
                ref={airportInputRef}
                type="text"
                role="combobox"
                aria-expanded={isAirportOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-label="Departure city or airport code"
                value={airportQuery}
                onFocus={() => {
                  setIsAirportOpen(true);
                  if (airportQuery.includes(`(${draft.originIata})`)) {
                    setAirportQuery("");
                  }
                }}
                onChange={(e) => {
                  setAirportQuery(e.target.value);
                  setIsAirportOpen(true);
                }}
                placeholder="Search city or IATA (e.g. Munich, MUC)"
                className="w-full min-h-[44px] rounded-[14px] pl-10 pr-10 t-body outline-none"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--label)",
                }}
              />
              {airportQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setAirportQuery("");
                    setIsAirportOpen(true);
                    airportInputRef.current?.focus();
                  }}
                  aria-label="Clear departure search"
                  className="absolute right-0 top-1/2 -translate-y-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-full cursor-pointer"
                  style={{ color: "var(--label-2)" }}
                >
                  <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>

            {isAirportOpen && (
              <div
                id={listboxId}
                role="listbox"
                aria-label="Matching departure airports"
                className="mt-2.5 max-h-[240px] overflow-y-auto rounded-[16px]"
                style={{
                  background: "var(--bg-grouped)",
                  border: "0.5px solid var(--separator)",
                }}
              >
                {airportSuggestions.length === 0 ? (
                  <div className="px-4 py-3 t-subhead t-secondary">
                    No matching airports found. Try a major city or 3-letter IATA code.
                  </div>
                ) : (
                  airportSuggestions.map((airport, index) => {
                    const selected = airport.iata === draft.originIata;
                    return (
                      <button
                        key={airport.iata}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectAirport(airport)}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer"
                        style={{
                          borderTop:
                            index > 0 ? "0.5px solid var(--separator)" : "none",
                          background: selected ? "var(--fill-2)" : "transparent",
                          color: "var(--label)",
                        }}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <MapPin
                            className="h-4 w-4 shrink-0 t-secondary"
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="t-subhead font-medium block truncate">
                              {airport.city}
                            </span>
                            <span className="t-caption-1 t-secondary block truncate">
                              {airport.country}
                            </span>
                          </span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span
                            className="t-caption-1 tabular-nums font-semibold rounded-[8px] px-2 py-1"
                            style={{
                              background: "var(--bg-cell)",
                              color: "var(--accent-text)",
                              border: "0.5px solid var(--separator)",
                            }}
                          >
                            {airport.iata}
                          </span>
                          {selected && (
                            <Check
                              className="h-4 w-4"
                              style={{ color: "var(--accent-text)" }}
                              strokeWidth={2.4}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {!isAirportOpen && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[
                { city: "Munich", country: "Germany", iata: "MUC", region: "europe" as const, defaultCurrency: "EUR" as const },
                { city: "Berlin", country: "Germany", iata: "BER", region: "europe" as const, defaultCurrency: "EUR" as const },
                { city: "Paris", country: "France", iata: "CDG", region: "europe" as const, defaultCurrency: "EUR" as const },
                { city: "Beijing", country: "China", iata: "PEK", region: "asia" as const, defaultCurrency: "CNY" as const },
                { city: "New York", country: "United States", iata: "JFK", region: "north-america" as const, defaultCurrency: "USD" as const },
              ].map((quick) => {
                const isSelected = draft.originIata === quick.iata;
                return (
                  <button
                    key={quick.iata}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectAirport(quick)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 t-caption-1 font-medium transition-colors cursor-pointer"
                    style={{
                      background: isSelected
                        ? "var(--accent-fill)"
                        : "var(--fill-2)",
                      color: isSelected ? "#ffffff" : "var(--label)",
                    }}
                  >
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    )}
                    <span>
                      {quick.city} · {quick.iata}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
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
                  draft.totalBudget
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
              {/* Flexible Days Stepper */}
              <div
                className="px-3.5 py-3 flex items-center justify-between gap-3"
                style={{ borderTop: "0.5px solid var(--separator)" }}
              >
                <div>
                  <div className="t-subhead font-medium">Trip length</div>
                  <div className="t-caption-1 t-secondary">2 to 21 days</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        flexibleDays: Math.max(2, prev.flexibleDays - 1),
                      }))
                    }
                    disabled={draft.flexibleDays <= 2}
                    aria-label="Decrease trip length"
                    className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] transition-opacity disabled:opacity-35 cursor-pointer"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  >
                    <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <span className="w-[62px] text-center t-headline tabular-nums">
                    {draft.flexibleDays}d
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        flexibleDays: Math.min(21, prev.flexibleDays + 1),
                      }))
                    }
                    disabled={draft.flexibleDays >= 21}
                    aria-label="Increase trip length"
                    className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] transition-opacity disabled:opacity-35 cursor-pointer"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--label)",
                    }}
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>
              </div>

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

          {/* Travelers Stepper */}
          <div
            className="px-3.5 py-3 flex items-center justify-between gap-3"
            style={{ borderTop: "0.5px solid var(--separator)" }}
          >
            <div>
              <div className="t-subhead font-medium">Travelers</div>
              <div className="t-caption-1 t-secondary">1 to 10 guests</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    travelers: Math.max(1, prev.travelers - 1),
                  }))
                }
                disabled={draft.travelers <= 1}
                aria-label="Decrease travelers"
                className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] transition-opacity disabled:opacity-35 cursor-pointer"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--label)",
                }}
              >
                <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              </button>
              <span className="w-[62px] text-center t-headline tabular-nums">
                {draft.travelers}
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    travelers: Math.min(10, prev.travelers + 1),
                  }))
                }
                disabled={draft.travelers >= 10}
                aria-label="Increase travelers"
                className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] transition-opacity disabled:opacity-35 cursor-pointer"
                style={{
                  background: "var(--fill-2)",
                  color: "var(--label)",
                }}
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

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
            Travel Style · Optional
          </h2>
          {draft.travelStyles.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({ ...prev, travelStyles: [] }))
              }
              className="min-h-[44px] min-w-[44px] px-2 -my-2 t-footnote font-medium cursor-pointer"
              style={{ color: "var(--accent-text)" }}
            >
              Clear ({draft.travelStyles.length})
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
            {STYLES.map((style) => {
              const active = draft.travelStyles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleStyle(style)}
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
                  {TRAVEL_STYLE_LABELS[style]}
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

      {/* Footer Actions */}
      <div className="pt-2 flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={Boolean(dateValidationError) || isSubmitting}
          className="apple-btn apple-btn--prominent flex-1 disabled:opacity-50"
        >
          <Sparkles className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
          <span>
            {isSubmitting ? "Curating Trips…" : "Find Itineraries"}
          </span>
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => onLoadDemo()}
          className="apple-btn apple-btn--tinted sm:w-auto"
        >
          Load Demo Brief
        </button>
      </div>
    </form>
  );

  if (mode === "onboarding") {
    return (
      <div
        className="min-h-dvh w-full px-4 py-8 sm:py-12"
        style={{
          background: "var(--bg-grouped)",
          color: "var(--label)",
          paddingTop: "calc(env(safe-area-inset-top) + 28px)",
          paddingBottom: "calc(env(safe-area-inset-bottom) + 32px)",
        }}
      >
        <div className="mx-auto max-w-[640px]">
          {/* Editorial Apple-style Onboarding Header */}
          <header className="mb-7 px-2 flex flex-col items-start gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-[14px] shadow-sm"
                style={{
                  background:
                    "linear-gradient(155deg, #0A84FF 0%, #0071EC 55%, #0055C4 100%)",
                }}
                aria-hidden="true"
              >
                <svg viewBox="0 0 64 64" className="h-7 w-7">
                  <circle
                    cx="32"
                    cy="32"
                    r="20"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity="0.34"
                    strokeWidth="2.5"
                  />
                  <g transform="translate(32 32) rotate(40)">
                    <polygon points="0,-16 6,0 -6,0" fill="#FFFFFF" />
                    <polygon
                      points="0,16 6,0 -6,0"
                      fill="#FFFFFF"
                      fillOpacity="0.46"
                    />
                    <circle cx="0" cy="0" r="2.2" fill="#0071EC" />
                  </g>
                </svg>
              </div>
              <div>
                <h1 className="t-large-title tracking-tight">Drift</h1>
              </div>
            </div>

            <p className="t-title-3 font-medium leading-snug">
              Swipe into your next trip.
            </p>
            <p className="t-subhead t-secondary max-w-[52ch]">
              Set your departure, real budget, and dates once. Drift curates
              grounded flight, stay, and activity itineraries that adapt with
              every swipe.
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

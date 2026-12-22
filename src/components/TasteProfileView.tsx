"use client";

import React, { useState } from "react";
import {
  Activity,
  BedDouble,
  CheckCircle2,
  Compass,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  ThumbsDown,
} from "lucide-react";
import {
  LearnedTasteProfile,
  REGION_LABELS,
  TRAVEL_STYLE_LABELS,
  TripBrief,
  formatMoney,
} from "@/types/travel";
import type { TasteBarItem, TasteInsights } from "@/lib/preferences/engine";

interface TasteProfileViewProps {
  embedded?: boolean;
  brief: TripBrief;
  tasteProfile: LearnedTasteProfile;
  tasteInsights: TasteInsights;
  onEditBrief: () => void;
  onResetTaste: () => void;
}

function PreferenceBarList({
  items,
  emptyLabel,
  barColor,
}: {
  items: TasteBarItem[];
  emptyLabel: string;
  barColor: string;
}) {
  if (items.length === 0) {
    return <p className="t-footnote t-secondary">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.key} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="t-subhead font-medium">{item.label}</span>
            <span className="t-caption-1 tabular-nums font-semibold t-secondary">
              {item.strengthPercent}%
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ background: "var(--fill-2)" }}
            role="progressbar"
            aria-label={item.label}
            aria-valuenow={item.strengthPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${item.strengthPercent}%`,
                background: barColor,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TasteProfileView({
  embedded = false,
  brief,
  tasteProfile,
  tasteInsights,
  onEditBrief,
  onResetTaste,
}: TasteProfileViewProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const stageToneColor =
    tasteInsights.learningStage === "Tuned to you"
      ? "var(--green-text)"
      : tasteInsights.learningStage === "Learning your taste"
      ? "var(--accent-text)"
      : "var(--orange-text)";

  const timeframeLabel =
    brief.timeframeMode === "exact" && brief.startDate && brief.endDate
      ? `${brief.startDate} → ${brief.endDate}`
      : `${brief.flexibleDays} days · ${brief.flexibleWindow}`;

  const { flightPercent, stayPercent, activitiesPercent } =
    tasteInsights.budgetSplit;

  return (
    <section aria-label="Learned taste profile" className="space-y-5">
      {!embedded && (
        <header className="px-1">
          <h1 className="t-large-title tracking-tight">Taste</h1>
          <p className="t-subhead t-secondary mt-0.5">
            Live preference signals learned from every swipe — combined with
            your hard constraints.
          </p>
        </header>
      )}

      {/* Learning Stage Card + Swipe Counters */}
      <div className="apple-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-footnote font-semibold"
            style={{
              background: "var(--fill-2)",
              color: stageToneColor,
            }}
          >
            {tasteInsights.learningStage === "Tuned to you" ? (
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{tasteInsights.learningStage}</span>
          </span>

          <span className="t-caption-1 t-secondary tabular-nums">
            {tasteProfile.excludedDestinations.length} destinations screened
          </span>
        </div>

        <p className="t-subhead t-secondary">
          {tasteInsights.stageDescription}
        </p>

        <div
          className="grid grid-cols-3 gap-2.5 pt-1"
          role="group"
          aria-label="Swipe counters"
        >
          <div
            className="rounded-[14px] p-3"
            style={{ background: "var(--bg-grouped)" }}
          >
            <div className="t-caption-1 t-secondary">Swipes</div>
            <div className="t-title-2 tabular-nums font-bold mt-0.5">
              {tasteProfile.totalSwipes}
            </div>
          </div>
          <div
            className="rounded-[14px] p-3"
            style={{ background: "var(--bg-grouped)" }}
          >
            <div className="t-caption-1 t-secondary">Saved</div>
            <div
              className="t-title-2 tabular-nums font-bold mt-0.5"
              style={{ color: "var(--green-text)" }}
            >
              {tasteProfile.rightSwipes}
            </div>
          </div>
          <div
            className="rounded-[14px] p-3"
            style={{ background: "var(--bg-grouped)" }}
          >
            <div className="t-caption-1 t-secondary">Passed</div>
            <div
              className="t-title-2 tabular-nums font-bold mt-0.5"
              style={{ color: "var(--red-text)" }}
            >
              {tasteProfile.leftSwipes}
            </div>
          </div>
        </div>
      </div>

      {/* Learned Travel Styles */}
      <div className="apple-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Compass
            className="h-4.5 w-4.5"
            style={{ color: "var(--accent-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <h2 className="t-headline">Learned Style Affinities</h2>
        </div>

        <PreferenceBarList
          items={tasteInsights.topStyles}
          emptyLabel="Save trips in Discover to build your preferred travel styles."
          barColor="var(--accent-fill)"
        />
      </div>

      {/* Climate, Pace & Accommodation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="apple-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sun
              className="h-4 w-4"
              style={{ color: "var(--orange-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Climate</h2>
          </div>
          <PreferenceBarList
            items={tasteInsights.topClimates}
            emptyLabel="No climate preference yet."
            barColor="var(--orange)"
          />
        </div>

        <div className="apple-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4"
              style={{ color: "var(--green-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Pace</h2>
          </div>
          <PreferenceBarList
            items={tasteInsights.topPaces}
            emptyLabel="No pace preference yet."
            barColor="var(--green)"
          />
        </div>

        <div className="apple-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BedDouble
              className="h-4 w-4"
              style={{ color: "var(--accent-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Stay Style</h2>
          </div>
          <PreferenceBarList
            items={tasteInsights.topAccommodations}
            emptyLabel="No stay preference yet."
            barColor="var(--accent-fill)"
          />
        </div>
      </div>

      {/* Learned Budget Split Bar */}
      <div className="apple-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="t-headline">Learned Budget Split</h2>
          <span className="t-caption-1 t-secondary">Adaptive EMA</span>
        </div>

        <div
          className="flex h-3 w-full overflow-hidden rounded-full"
          style={{ background: "var(--fill-2)" }}
          role="img"
          aria-label={`Budget split: ${flightPercent}% flights, ${stayPercent}% stays, ${activitiesPercent}% activities`}
        >
          <div
            style={{
              width: `${flightPercent}%`,
              background: "var(--accent-fill)",
            }}
          />
          <div
            style={{
              width: `${stayPercent}%`,
              background: "var(--green)",
            }}
          />
          <div
            style={{
              width: `${activitiesPercent}%`,
              background: "var(--orange)",
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ background: "var(--accent-fill)" }}
              aria-hidden="true"
            />
            <span className="t-footnote tabular-nums">
              Flights <strong>{flightPercent}%</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ background: "var(--green)" }}
              aria-hidden="true"
            />
            <span className="t-footnote tabular-nums">
              Stays <strong>{stayPercent}%</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ background: "var(--orange)" }}
              aria-hidden="true"
            />
            <span className="t-footnote tabular-nums">
              Activities <strong>{activitiesPercent}%</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Avoided Traits & Dislike Breakdown */}
      <div className="apple-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ThumbsDown
              className="h-4.5 w-4.5"
              style={{ color: "var(--red-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Pass Feedback &amp; Exclusions</h2>
          </div>
          <span className="t-caption-1 tabular-nums t-secondary">
            {tasteProfile.excludedDestinations.length} excluded
          </span>
        </div>

        {tasteInsights.avoidedStyles.length === 0 &&
        tasteInsights.dislikeBreakdown.length === 0 ? (
          <p className="t-footnote t-secondary">
            Pass on cards or tap quick-reason pills to teach Drift what to
            steer away from.
          </p>
        ) : (
          <div className="space-y-4">
            {tasteInsights.avoidedStyles.length > 0 && (
              <div className="space-y-2">
                <div className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                  Deprioritized Vibes
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {tasteInsights.avoidedStyles.map((item) => (
                    <span
                      key={item.key}
                      className="rounded-full px-3 py-1 t-caption-1 font-medium"
                      style={{
                        background: "var(--fill-2)",
                        color: "var(--red-text)",
                      }}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {tasteInsights.dislikeBreakdown.length > 0 && (
              <div className="space-y-2">
                <div className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                  Pass Reasons
                </div>
                <div className="flex flex-wrap gap-2">
                  {tasteInsights.dislikeBreakdown.map((entry) => (
                    <span
                      key={entry.reason}
                      className="rounded-[10px] px-3 py-1.5 t-footnote font-medium tabular-nums"
                      style={{
                        background: "var(--bg-grouped)",
                        border: "0.5px solid var(--separator)",
                      }}
                    >
                      {entry.label}: <strong>{entry.count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active S0 Hard Constraints Summary */}
      <div className="apple-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-4.5 w-4.5 t-secondary"
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Active Trip Constraints</h2>
          </div>
          <button
            type="button"
            onClick={onEditBrief}
            className="apple-btn apple-btn--tinted text-[0.9375rem]"
            style={{ padding: "0 14px" }}
          >
            Edit Trip Brief
          </button>
        </div>

        <div
          className="rounded-[16px] overflow-hidden"
          style={{
            background: "var(--bg-grouped)",
            border: "0.5px solid var(--separator)",
          }}
        >
          {[
            {
              label: "Origin",
              value: `${brief.originCity} (${brief.originIata})`,
            },
            {
              label: "Max Budget",
              value: `${formatMoney(brief.totalBudget, brief.currency)} (${brief.currency})`,
            },
            { label: "Timeframe", value: timeframeLabel },
            {
              label: "Travelers",
              value:
                brief.travelers === 1 ? "1 guest" : `${brief.travelers} guests`,
            },
            {
              label: "Region",
              value: REGION_LABELS[brief.preferredRegion],
            },
            {
              label: "Styles",
              value:
                brief.travelStyles.length > 0
                  ? brief.travelStyles
                      .map((s) => TRAVEL_STYLE_LABELS[s])
                      .join(", ")
                  : "Open to anything",
            },
            {
              label: "Activities",
              value: brief.includeActivities ? "Included" : "Excluded",
            },
          ].map((row, idx) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-4 px-3.5 py-2.5"
              style={{
                borderTop:
                  idx > 0 ? "0.5px solid var(--separator)" : "none",
              }}
            >
              <span className="t-footnote t-secondary shrink-0">
                {row.label}
              </span>
              <span className="t-footnote font-medium text-right">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Reset Learned Taste with 2-Step Inline Confirmation */}
      <div className="apple-card p-4 sm:p-5">
        {!confirmingReset ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="t-headline">Reset Learned Taste</h2>
              <p className="t-footnote t-secondary mt-0.5">
                Clear swipe signals and start fresh while keeping saved trips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="apple-btn apple-btn--tinted text-[0.9375rem]"
              style={{ color: "var(--red-text)" }}
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Reset Learned Taste</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3" role="alert">
            <div>
              <h2 className="t-headline" style={{ color: "var(--red-text)" }}>
                Reset taste signals?
              </h2>
              <p className="t-footnote t-secondary mt-0.5">
                This clears your learned style scores, pass reasons, and
                destination exclusions. Your saved trips stay intact.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="apple-btn apple-btn--tinted flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetTaste();
                  setConfirmingReset(false);
                }}
                className="apple-btn apple-btn--destructive flex-1"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

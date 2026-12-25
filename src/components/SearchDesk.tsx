"use client";

import React from "react";
import {
  BedDouble,
  CalendarDays,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  Plane,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import {
  describeFlight,
  formatDayLabel,
  formatDateRange,
  formatPriceSource,
  getPriceRanges,
  getStayOptions,
  showPrice,
} from "@/components/cardHelpers";
import {
  REGION_LABELS,
  TRIP_KIND_LABELS,
  formatMoney,
  type ItineraryCard,
  type TripBrief,
} from "@/types/travel";

const describeWhen = (brief: TripBrief): string =>
  brief.timeframeMode === "exact" && brief.startDate && brief.endDate
    ? formatDateRange(brief.startDate, brief.endDate)
    : `${brief.flexibleDays} days, ${brief.flexibleWindow.replace(/^Next/, "next")}`;

/** All in one line: "From Munich · 4 days, next 3 months · 2 people". */
export const describeSearch = (brief: TripBrief): string =>
  [
    `From ${brief.originCity}`,
    describeWhen(brief),
    ...(brief.totalBudget === undefined
      ? []
      : [`about ${formatMoney(brief.totalBudget, brief.currency)}`]),
    brief.travelers === 1 ? "1 person" : `${brief.travelers} people`,
  ].join(" · ");

/** Left of the swipe deck on wide screens: what was asked for, and what comes next. */
export function SearchSummary({
  brief,
  upNext,
  onEdit,
  onOpenDetails,
}: {
  brief: TripBrief;
  /** Empty while the reveal is on, as it would give the surprise away. */
  upNext: ItineraryCard[];
  onEdit: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
}) {
  const rows = [
    { icon: Plane, label: "From", value: `${brief.originCity} (${brief.originIata})` },
    { icon: CalendarDays, label: "When", value: describeWhen(brief) },
    {
      icon: Wallet,
      label: "Budget",
      value:
        brief.totalBudget === undefined
          ? "Open"
          : `About ${formatMoney(brief.totalBudget, brief.currency)}`,
    },
    {
      icon: Users,
      label: "Travelers",
      value: brief.travelers === 1 ? "1 person" : `${brief.travelers} people`,
    },
    { icon: MapPin, label: "Where", value: REGION_LABELS[brief.preferredRegion] },
    {
      icon: Heart,
      label: "Kind of trip",
      value: brief.tripKinds.map((kind) => TRIP_KIND_LABELS[kind]).join(", ") || "Anything",
    },
  ];
  return (
    <aside aria-label="Your search" className="space-y-4">
      <div className="apple-card p-4">
        <h2 className="t-headline">Your search</h2>
        <dl className="mt-2">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-2.5 py-1.5">
              <Icon
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="t-caption-1 t-secondary">{label}</dt>
                <dd className="t-subhead font-medium">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
        <button
          type="button"
          onClick={onEdit}
          className="apple-btn apple-btn--tinted mt-2 w-full text-[0.9375rem]"
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Edit Inputs
        </button>
      </div>

      {upNext.length > 0 && (
        <div className="apple-card p-2">
          <h2 className="px-2 pt-2 pb-1 t-headline">Up next</h2>
          <ul>
            {upNext.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onOpenDetails(card)}
                  className="flex w-full items-center gap-3 rounded-[14px] p-2 text-left transition-colors hover:bg-[var(--fill-2)] cursor-pointer"
                >
                  <PlacePhoto
                    card={card}
                    width={500}
                    className="h-12 w-16 shrink-0 rounded-[10px]"
                  />
                  <span className="min-w-0">
                    <span className="block t-subhead font-semibold truncate">
                      {card.destinationCity}
                    </span>
                    <span className="block t-caption-1 t-secondary tabular-nums truncate">
                      {getPriceRanges(card).exclRangeLabel}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

function StayRow({ stay }: { stay: ReturnType<typeof getStayOptions>[number] }) {
  return (
    <li className="flex items-center gap-3 py-2">
      {stay.photos?.[0] ? (
        // eslint-disable-next-line @next/next/no-img-element -- photo from the booking site
        <img
          src={stay.photos[0]}
          alt=""
          className="h-12 w-12 shrink-0 rounded-[10px] object-cover"
        />
      ) : (
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px]"
          style={{ background: "var(--fill-2)", color: "var(--accent-text)" }}
        >
          <BedDouble className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block t-subhead font-semibold truncate">{stay.name}</span>
        <span className="flex items-center gap-2 t-caption-1 t-secondary">
          {typeof stay.rating === "number" && stay.rating > 0 && (
            <span className="inline-flex items-center gap-0.5 tabular-nums">
              <Star
                className="h-3 w-3 fill-current"
                style={{ color: "var(--orange-text)" }}
                aria-hidden="true"
              />
              {stay.rating.toFixed(1)}
              {stay.ratingOutOf ? "/10" : ""}
            </span>
          )}
          <span className="truncate">{stay.neighborhood}</span>
        </span>
      </span>
      <span className="t-subhead font-semibold tabular-nums">{showPrice(stay.price)}</span>
    </li>
  );
}

const TITLE = "flex items-center gap-2 t-footnote font-semibold uppercase tracking-wide t-secondary";

/** Right of the swipe deck on wide screens: what a phone shows only after a tap. */
export function TripPreview({
  card,
  onOpenDetails,
  onAsk,
}: {
  card: ItineraryCard;
  onOpenDetails: () => void;
  onAsk: () => void;
}) {
  return (
    <aside aria-label={`${card.destinationCity} at a glance`} className="space-y-4">
      <section className="apple-card p-5 space-y-4">
        <div>
          <h2 className={TITLE}>
            <Sparkles className="h-4 w-4 t-accent" strokeWidth={2} aria-hidden="true" />
            Why this fits you
          </h2>
          <p className="mt-1.5 t-subhead">{card.whyThisFits}</p>
        </div>
        <div className="rounded-[14px] px-3.5 py-2.5" style={{ background: "var(--fill-2)" }}>
          <h2 className={TITLE}>
            <Scale className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Honest trade-off
          </h2>
          <p className="mt-1 t-subhead">{card.honestTradeOff}</p>
        </div>
        <div className="flex flex-wrap gap-2.5 [&>button]:flex-1 [&>button]:whitespace-nowrap">
          <button
            type="button"
            onClick={onAsk}
            className="apple-btn apple-btn--tinted text-[0.9375rem]"
            style={{ padding: "0 12px" }}
          >
            <MessageCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Ask or change
          </button>
          <button
            type="button"
            onClick={onOpenDetails}
            className="apple-btn apple-btn--prominent text-[0.9375rem]"
            style={{ padding: "0 12px" }}
          >
            View &amp; Book
            <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="apple-card p-5">
        <h2 className={TITLE}>
          <Plane className="h-4 w-4 t-accent" strokeWidth={2} aria-hidden="true" />
          Flight and stay
        </h2>
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="t-subhead font-semibold">{describeFlight(card.flight)}</p>
            <p className="t-caption-1 t-secondary">{formatPriceSource(card.flight.price)}</p>
          </div>
          <p className="t-subhead font-semibold tabular-nums">{showPrice(card.flight.price)}</p>
        </div>
        <ul className="mt-2 divide-y divide-[var(--separator)] border-t border-[var(--separator)]">
          {getStayOptions(card).map((stay) => (
            <StayRow key={stay.name} stay={stay} />
          ))}
        </ul>
      </section>

      <section className="apple-card p-5">
        <h2 className={TITLE}>
          <CalendarDays className="h-4 w-4 t-accent" strokeWidth={2} aria-hidden="true" />
          Day by day
        </h2>
        <ol className="mt-3 space-y-3.5 border-l-2 border-[var(--separator)] pl-4">
          {card.dayByDay.map((day) => (
            <li key={day.day} className="relative">
              <span
                className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full"
                style={{ background: "var(--accent-fill)" }}
                aria-hidden="true"
              />
              <p className="t-caption-1 font-semibold t-accent">{formatDayLabel(day)}</p>
              <p className="t-subhead font-semibold">{day.title}</p>
              <p className="t-footnote t-secondary">{day.summary}</p>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

/** Keeps the place of the preview while the first trips are looked up. */
export function TripPreviewSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      {[96, 180, 150].map((height) => (
        <div key={height} className="apple-card space-y-3 p-5">
          <div className="h-4 w-36 rounded-lg" style={{ background: "var(--fill)" }} />
          <div
            className="w-full animate-pulse rounded-[14px] motion-reduce:animate-none"
            style={{ height, background: "var(--fill-2)" }}
          />
        </div>
      ))}
    </div>
  );
}

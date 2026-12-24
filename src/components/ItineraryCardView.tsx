"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  BedDouble,
  CheckCircle2,
  ChevronRight,
  Compass,
  Plane,
  Radio,
  Scale,
  Sparkles,
  Star,
  Ticket,
} from "lucide-react";
import {
  ACCOMMODATION_LABELS,
  ItineraryCard,
  formatMoney,
} from "@/types/travel";
import { generateDestinationFallbackSvg } from "@/lib/constants/images";
import {
  formatCheckedTime,
  formatFlightStopsLabel,
  getBudgetStatus,
  getLiveGroundingBadge,
  getPriceRanges,
  getStayOptions,
} from "@/components/cardHelpers";

interface ItineraryCardViewProps {
  card: ItineraryCard;
  onOpenDetails: () => void;
  showTapHint?: boolean;
  footerSlot?: React.ReactNode;
}

export function ItineraryCardView({
  card,
  onOpenDetails,
  showTapHint = true,
  footerSlot,
}: ItineraryCardViewProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const fallbackSrc =
    card.heroImageFallbackUrl ||
    generateDestinationFallbackSvg(
      card.destinationCity,
      card.destinationCountry,
      card.heroAccentColor
    );

  const activeImageSrc =
    failedImageUrl === card.heroImageUrl ? fallbackSrc : card.heroImageUrl;

  const budgetStatus = getBudgetStatus(card);
  const groundingBadge = getLiveGroundingBadge(card);
  const stayOptions = getStayOptions(card);
  const ranges = getPriceRanges(card);
  const hasActivities = card.activities.length > 0;
  const guestLabel = card.travelers === 1 ? "1 guest" : `${card.travelers} guests`;
  const stopsLabel = formatFlightStopsLabel(card.flight.stops);

  const flightTimeSegment =
    card.flight.departureTime && card.flight.arrivalTime
      ? `${card.flight.departureTime} → ${card.flight.arrivalTime}`
      : card.flight.durationText;

  const flightPreviewLine = [
    card.flight.airline,
    flightTimeSegment,
    stopsLabel,
  ]
    .filter(Boolean)
    .join(" · ");

  const isAirbnbDirect =
    Boolean(card.stay.isDirectListing) &&
    (card.stay.type === "airbnb-apartment" ||
      card.stay.directListingUrl?.includes("airbnb") ||
      card.stay.name.toLowerCase().includes("airbnb"));

  const stayTypeLabel = isAirbnbDirect
    ? "Exact Airbnb"
    : ACCOMMODATION_LABELS[card.stay.type];

  return (
    <article
      className="apple-card overflow-hidden select-none shadow-sm"
      aria-label={`${card.destinationCity}, ${card.destinationCountry} itinerary`}
    >
      {/* Hero Visual Header */}
      <div
        onClick={onOpenDetails}
        className="relative aspect-[16/10] w-full overflow-hidden cursor-pointer"
        style={{ background: card.heroAccentColor || "#1c1c1e" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- uses native onError fallback to inline data-URI SVG */}
        <img
          src={activeImageSrc}
          alt={card.heroImageAlt}
          onError={() => {
            if (failedImageUrl !== card.heroImageUrl) {
              setFailedImageUrl(card.heroImageUrl);
            }
          }}
          className="h-full w-full object-cover"
          draggable={false}
        />

        {/* Strengthened top dimming scrim so clear Liquid Glass badges keep >= 4.5:1 over bright skies */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.38) 55%, transparent 100%)",
          }}
          aria-hidden="true"
        />

        {/* Bottom gradient scrim for destination typography legibility */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.46) 58%, transparent 100%)",
          }}
          aria-hidden="true"
        />

        {/* Top Corner Floating Clear Liquid Glass Badges (only over rich media) */}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="glass--clear inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 font-semibold">
              <Radio
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color: groundingBadge.isLive ? "#5CE686" : "#FFFFFF",
                }}
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span>{groundingBadge.label}</span>
            </span>

            {card.isWildcard && (
              <span className="glass--clear inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 font-semibold">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Wildcard Pick</span>
              </span>
            )}
          </div>

          <span className="glass--clear inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 font-semibold tabular-nums">
            <Compass
              className="h-3.5 w-3.5 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>
              {card.durationDays}d · {guestLabel}
            </span>
          </span>
        </div>

        {/* Bottom Destination Title & Tagline */}
        <div className="absolute inset-x-4 bottom-3.5 text-white">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h2 className="t-title-1 leading-tight tracking-tight text-white">
              {card.destinationCity}
            </h2>
            <span className="t-subhead font-medium text-white/90">
              {card.destinationCountry}
            </span>
          </div>
          <p className="t-subhead text-white/90 mt-0.5 line-clamp-1">
            {card.tagline}
          </p>
        </div>
      </div>

      {/* Content Layer Body (Opaque --bg-cell, NEVER Liquid Glass) */}
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Cost vs Budget Summary */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="t-title-2 tabular-nums font-bold">
                {ranges.exclRangeLabel}
              </span>
              <span className="t-footnote t-secondary">excl. activities</span>
            </div>
            {hasActivities && (
              <div className="mt-0.5 t-caption-1 t-secondary tabular-nums font-medium">
                {ranges.inclRangeLabel} incl. activities
              </div>
            )}
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 font-semibold tabular-nums"
            style={{
              background: "var(--fill-2)",
              color: budgetStatus.isOver
                ? "var(--orange-text)"
                : "var(--green-text)",
            }}
          >
            {budgetStatus.isOver ? (
              <AlertCircle
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            )}
            <span>{budgetStatus.label}</span>
          </span>
        </div>

        {/* Mini Cost Breakdown Pills */}
        <div className="flex flex-wrap gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 t-caption-1 font-medium tabular-nums"
            style={{ background: "var(--fill-2)", color: "var(--label)" }}
          >
            <Plane
              className="h-3.5 w-3.5 t-secondary"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>
              Flight{" "}
              {formatMoney(card.flight.price.amount, card.flight.price.currency)}
            </span>
          </span>

          <span
            className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 t-caption-1 font-medium tabular-nums"
            style={{ background: "var(--fill-2)", color: "var(--label)" }}
          >
            <BedDouble
              className="h-3.5 w-3.5 t-secondary"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>
              {stayOptions.length > 1
                ? `${stayOptions.length} stays · ${ranges.stayRangeLabel}`
                : `Stay ${formatMoney(card.stay.price.amount, card.stay.price.currency)}`}
            </span>
          </span>

          {hasActivities && (
            <span
              className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 t-caption-1 font-medium tabular-nums"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            >
              <Ticket
                className="h-3.5 w-3.5 t-secondary"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                Activities {formatMoney(ranges.activitiesTotal, card.currency)}
              </span>
            </span>
          )}
        </div>

        {/* Crisp Flight & Stay Live Preview Strip */}
        <div
          className="rounded-[14px] overflow-hidden"
          style={{
            background: "var(--bg-grouped)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Plane
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="t-caption-1 font-medium truncate">
                {flightPreviewLine}
              </span>
            </div>
            {card.flight.isLivePrice && (
              <span
                className="t-caption-2 font-semibold shrink-0"
                style={{ color: "var(--green-text)" }}
              >
                Live
              </span>
            )}
          </div>

          <div
            className="px-3 py-2 flex items-center justify-between gap-2"
            style={{ borderTop: "0.5px solid var(--separator)" }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <BedDouble
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="t-caption-1 font-medium truncate">
                {stayTypeLabel} · {card.stay.name}
                {stayOptions.length > 1 ? ` (+${stayOptions.length - 1} options)` : ""}
              </span>
            </div>
            {typeof card.stay.rating === "number" && card.stay.rating > 0 && (
              <span className="inline-flex items-center gap-1 t-caption-1 font-semibold tabular-nums shrink-0">
                <Star
                  className="h-3 w-3 fill-current"
                  style={{ color: "var(--orange-text)" }}
                  aria-hidden="true"
                />
                <span>{card.stay.rating.toFixed(2)}</span>
              </span>
            )}
          </div>
        </div>

        {/* 3–4 Crisp Vibe Tags */}
        <div className="flex flex-wrap gap-1.5">
          {card.vibeTags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="rounded-full px-2.5 py-1 t-caption-1 font-medium"
              style={{
                background: "var(--bg-grouped)",
                color: "var(--label-2)",
                border: "0.5px solid var(--separator)",
              }}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Honest Trade-Off Callout */}
        <div
          className="rounded-[14px] px-3.5 py-2.5 flex items-start gap-2.5"
          style={{ background: "var(--fill-2)" }}
        >
          <Scale
            className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <span className="t-caption-1 font-semibold uppercase tracking-wide t-secondary block">
              Honest Trade-Off
            </span>
            <p className="t-footnote leading-snug mt-0.5">
              {card.honestTradeOff}
            </p>
          </div>
        </div>

        {/* Grounding Timestamp Footer & Full Breakdown Tap Row */}
        <div
          className="pt-2 flex flex-wrap items-center justify-between gap-2"
          style={{ borderTop: "0.5px solid var(--separator)" }}
        >
          <span className="t-caption-1 t-secondary truncate">
            {card.flight.price.sourceLabel} · {formatCheckedTime(card.checkedAt)}
          </span>

          {showTapHint && (
            <button
              type="button"
              onClick={onOpenDetails}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-2 -my-2 t-footnote font-semibold cursor-pointer"
              style={{ color: "var(--accent-text)" }}
            >
              <span>Full breakdown &amp; booking</span>
              <ChevronRight
                className="h-4 w-4"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {footerSlot}
      </div>
    </article>
  );
}

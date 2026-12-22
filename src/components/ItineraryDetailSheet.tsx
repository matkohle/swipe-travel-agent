"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  BedDouble,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  Plane,
  Radio,
  Scale,
  ShieldAlert,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import {
  ACCOMMODATION_LABELS,
  CLIMATE_LABELS,
  ItineraryCard,
  PACE_LABELS,
  formatMoney,
} from "@/types/travel";
import { generateDestinationFallbackSvg } from "@/lib/constants/images";
import {
  formatCheckedTime,
  formatDateRange,
  formatFlightStopsLabel,
  formatItinerarySummaryText,
  getBudgetStatus,
  getLiveGroundingBadge,
} from "@/components/cardHelpers";

interface ItineraryDetailSheetProps {
  card: ItineraryCard | null;
  source: "discover" | "saved";
  onClose: () => void;
  onPass?: (card: ItineraryCard) => void;
  onSave?: (card: ItineraryCard) => void;
  onRemove?: (card: ItineraryCard) => void;
}

function parsePostDataEntries(postData?: string): Array<[string, string]> {
  if (!postData) return [];
  const trimmed = postData.trim();
  if (!trimmed) return [];
  if (!trimmed.includes("=")) {
    return [["u", trimmed]];
  }
  return Array.from(new URLSearchParams(trimmed).entries());
}

export function ItineraryDetailSheet({
  card,
  source,
  onClose,
  onPass,
  onSave,
  onRemove,
}: ItineraryDetailSheetProps) {
  const titleId = useId();
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [failedStayPhotos, setFailedStayPhotos] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!card) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [card, onClose]);

  const bookingPostEntries = useMemo(
    () => parsePostDataEntries(card?.flight.bookingRequest?.postData),
    [card?.flight.bookingRequest?.postData]
  );

  if (!card) return null;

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
  const isCopied = copiedId === card.id;
  const guestLabel =
    card.travelers === 1 ? "1 guest" : `${card.travelers} guests`;
  const stopsLabel = formatFlightStopsLabel(card.flight.stops);

  const visibleStayPhotos = (card.stay.photos ?? []).filter(
    (url) => !failedStayPhotos[url]
  );

  const directStayLink =
    card.stay.bookingLinks.find((l) => l.kind === "direct") ??
    (card.stay.isDirectListing && card.stay.directListingUrl
      ? {
          provider: card.stay.directListingUrl.includes("airbnb")
            ? "Airbnb"
            : "Property",
          label: "Book This Property",
          url: card.stay.directListingUrl,
          kind: "direct" as const,
        }
      : undefined);

  const secondaryStayLinks = card.stay.bookingLinks.filter(
    (l) => !directStayLink || l.url !== directStayLink.url
  );

  const isAirbnbDirect = Boolean(
    directStayLink &&
      (directStayLink.url.includes("airbnb") ||
        directStayLink.provider.toLowerCase().includes("airbnb") ||
        card.stay.type === "airbnb-apartment")
  );

  const handleCopySummary = async () => {
    const text = formatItinerarySummaryText(card);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(card.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === card.id ? null : prev));
      }, 2200);
    } catch {
      // Fallback ignored gracefully if clipboard permission blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-up Sheet */}
      <div
        className="relative z-10 flex w-full max-w-[700px] max-h-[92dvh] flex-col rounded-t-[24px] sm:rounded-[24px] overflow-hidden shadow-2xl"
        style={{
          background: "var(--bg-grouped)",
          color: "var(--label)",
          transition: "transform 0.35s var(--ease-sheet)",
        }}
      >
        {/* Top Bar with Grabber & Close */}
        <div
          className="shrink-0 px-4 pt-2.5 pb-3"
          style={{
            background: "var(--bg-cell)",
            borderBottom: "0.5px solid var(--separator)",
          }}
        >
          <div className="sheet-grabber sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="t-headline truncate">
                {card.destinationCity}, {card.destinationCountry}
              </h2>
              <p className="t-caption-1 t-secondary truncate">
                {formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} ·{" "}
                {card.durationDays}d · {guestLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close itinerary details"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full cursor-pointer"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            >
              <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Layer */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Hero Header & Total Cost Card */}
          <div className="apple-card overflow-hidden">
            <div
              className="relative aspect-[16/9] w-full overflow-hidden"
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
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
                style={{
                  background:
                    "linear-gradient(to top, rgba(0,0,0,0.84) 0%, rgba(0,0,0,0.44) 56%, transparent 100%)",
                }}
                aria-hidden="true"
              />
              <div className="absolute inset-x-4 bottom-3.5 text-white">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="glass--clear inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 t-caption-1 font-semibold">
                    <Radio
                      className="h-3.5 w-3.5"
                      style={{
                        color: groundingBadge.isLive ? "#5CE686" : "#FFFFFF",
                      }}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    {groundingBadge.label}
                  </span>
                  {card.isWildcard && (
                    <span className="glass--clear inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 t-caption-1 font-semibold">
                      <Sparkles
                        className="h-3.5 w-3.5"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      Wildcard Pick
                    </span>
                  )}
                  <span className="glass--clear inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 t-caption-1 font-semibold">
                    {CLIMATE_LABELS[card.climate]} · {PACE_LABELS[card.pace]}
                  </span>
                </div>
                <p className="t-subhead text-white/95 font-medium">
                  {card.tagline}
                </p>
              </div>
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 t-caption-1 t-secondary">
                  <Calendar
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>
                    {formatDateRange(
                      card.resolvedStartDate,
                      card.resolvedEndDate
                    )}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="t-title-2 tabular-nums font-bold">
                    {formatMoney(card.estimatedTotal, card.currency)}
                  </span>
                  <span className="t-footnote t-secondary">estimated total</span>
                </div>
              </div>

              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 t-footnote font-semibold tabular-nums"
                style={{
                  background: "var(--fill-2)",
                  color: budgetStatus.isOver
                    ? "var(--orange-text)"
                    : "var(--green-text)",
                }}
              >
                {budgetStatus.isOver ? (
                  <AlertCircle
                    className="h-4 w-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="h-4 w-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                )}
                {budgetStatus.label}
              </span>
            </div>
          </div>

          {/* Why This Fits & Honest Trade-Off */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="apple-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 t-caption-1 font-semibold uppercase tracking-wide t-accent">
                <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Why this fits you</span>
              </div>
              <p className="t-subhead leading-relaxed">{card.whyThisFits}</p>
              {card.isWildcard && (
                <p
                  className="t-footnote pt-1.5 mt-1.5"
                  style={{
                    borderTop: "0.5px solid var(--separator)",
                    color: "var(--label-2)",
                  }}
                >
                  <strong style={{ color: "var(--label)" }}>Wildcard:</strong>{" "}
                  {card.wildcardReason ||
                    "Curated outside your usual pattern to test fresh destination value."}
                </p>
              )}
            </div>

            <div className="apple-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                <Scale className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Honest Trade-Off</span>
              </div>
              <p className="t-subhead leading-relaxed">{card.honestTradeOff}</p>
            </div>
          </div>

          {/* Bookable Flight Card */}
          <section
            aria-labelledby={`${titleId}-flight`}
            className="apple-card p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {card.flight.airlineLogoUrl &&
                failedLogoUrl !== card.flight.airlineLogoUrl ? (
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] p-1"
                    style={{
                      background: "#ffffff",
                      border: "0.5px solid var(--separator)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- airline logo with fallback */}
                    <img
                      src={card.flight.airlineLogoUrl}
                      alt={card.flight.airline}
                      onError={() =>
                        setFailedLogoUrl(card.flight.airlineLogoUrl ?? null)
                      }
                      className="h-full w-full object-contain"
                    />
                  </span>
                ) : (
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <Plane
                      className="h-4.5 w-4.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id={`${titleId}-flight`} className="t-headline truncate">
                      {card.flight.airline}
                      {card.flight.flightNumber
                        ? ` · ${card.flight.flightNumber}`
                        : ""}
                    </h3>
                    {card.flight.isLivePrice && (
                      <span
                        className="rounded-full px-2 py-0.5 t-caption-2 font-semibold"
                        style={{
                          background: "var(--fill-2)",
                          color: "var(--green-text)",
                        }}
                      >
                        Live fare
                      </span>
                    )}
                  </div>
                  <p className="t-footnote t-secondary">
                    {card.flight.originIata} → {card.flight.destinationIata} ·{" "}
                    {stopsLabel} · {card.flight.durationText}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="t-headline tabular-nums">
                  {formatMoney(
                    card.flight.price.amount,
                    card.flight.price.currency
                  )}
                </div>
                <div className="t-caption-2 t-secondary">
                  {card.flight.isLivePrice ? "live round-trip" : "round-trip est."}
                </div>
              </div>
            </div>

            {(card.flight.departureTime || card.flight.arrivalTime) && (
              <div
                className="rounded-[12px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 t-subhead font-semibold tabular-nums"
                style={{ background: "var(--bg-grouped)" }}
              >
                <span>
                  {card.flight.departureTime || "—"}{" "}
                  {card.flight.originIata} → {card.flight.arrivalTime || "—"}{" "}
                  {card.flight.destinationIata}
                </span>
                <span className="t-caption-1 font-normal t-secondary">
                  {card.flight.departureDate} – {card.flight.returnDate}
                </span>
              </div>
            )}

            <p className="t-subhead">{card.flight.routeSummary}</p>

            <div className="t-caption-1 t-secondary">
              {card.flight.departureDate} → {card.flight.returnDate} ·{" "}
              {card.flight.price.sourceLabel} ·{" "}
              {formatCheckedTime(card.flight.price.checkedAt)}
            </div>

            {/* Direct Google Flights / Airline POST Checkout + Search Links */}
            <div className="flex flex-wrap gap-2 pt-1">
              {card.flight.bookingRequest && (
                <form
                  method="POST"
                  action={card.flight.bookingRequest.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {bookingPostEntries.map(([name, value], idx) => (
                    <input
                      key={`${name}-${idx}`}
                      type="hidden"
                      name={name}
                      value={value}
                    />
                  ))}
                  <button
                    type="submit"
                    className="apple-btn apple-btn--prominent text-[0.9375rem]"
                    style={{ padding: "0 16px" }}
                  >
                    <span>
                      Book with {card.flight.bookingRequest.bookWith}
                    </span>
                    <ExternalLink
                      className="h-3.5 w-3.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </button>
                </form>
              )}

              {card.flight.bookingLinks.map((link) => (
                <a
                  key={`${link.provider}-${link.url}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn apple-btn--tinted text-[0.9375rem] no-underline"
                  style={{ padding: "0 14px" }}
                >
                  <span>{link.provider}</span>
                  <ExternalLink
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </section>

          {/* Bookable Stay Card */}
          <section
            aria-labelledby={`${titleId}-stay`}
            className="apple-card p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]"
                  style={{
                    background: "var(--fill-2)",
                    color: "var(--accent-text)",
                  }}
                >
                  <BedDouble
                    className="h-4.5 w-4.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id={`${titleId}-stay`} className="t-headline">
                      {card.stay.name}
                    </h3>
                    {card.stay.isLivePrice && (
                      <span
                        className="rounded-full px-2 py-0.5 t-caption-2 font-semibold"
                        style={{
                          background: "var(--fill-2)",
                          color: "var(--green-text)",
                        }}
                      >
                        Live rate
                      </span>
                    )}
                  </div>
                  <p className="t-footnote t-secondary">
                    {ACCOMMODATION_LABELS[card.stay.type]} ·{" "}
                    {card.stay.neighborhood}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="t-headline tabular-nums">
                  {formatMoney(card.stay.price.amount, card.stay.price.currency)}
                </div>
                <div className="t-caption-2 tabular-nums t-secondary">
                  {card.stay.nights}n ·{" "}
                  {formatMoney(card.stay.nightlyRate, card.stay.price.currency)}
                  /night
                </div>
              </div>
            </div>

            {/* Stay Rating & Badges */}
            {(typeof card.stay.rating === "number" ||
              (card.stay.badges && card.stay.badges.length > 0)) && (
              <div className="flex flex-wrap items-center gap-2">
                {typeof card.stay.rating === "number" && card.stay.rating > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 t-caption-1 font-semibold tabular-nums"
                    style={{
                      background: "var(--bg-grouped)",
                      border: "0.5px solid var(--separator)",
                    }}
                  >
                    <Star
                      className="h-3.5 w-3.5 fill-current"
                      style={{ color: "var(--orange-text)" }}
                      aria-hidden="true"
                    />
                    <span>{card.stay.rating.toFixed(2)}</span>
                    {typeof card.stay.reviewCount === "number" &&
                      card.stay.reviewCount > 0 && (
                        <span className="t-secondary font-normal">
                          ({card.stay.reviewCount.toLocaleString("en-US")}{" "}
                          reviews)
                        </span>
                      )}
                  </span>
                )}

                {card.stay.badges?.map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 t-caption-1 font-semibold"
                    style={{
                      background: "var(--fill-2)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <Award
                      className="h-3.5 w-3.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{badge}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Horizontal Scrollable Stay Photo Gallery */}
            {visibleStayPhotos.length > 0 && (
              <div
                className="flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory"
                aria-label={`${card.stay.name} photos`}
              >
                {visibleStayPhotos.map((photoUrl, index) => (
                  <div
                    key={photoUrl}
                    className="relative h-36 w-52 shrink-0 snap-start overflow-hidden rounded-[14px]"
                    style={{
                      background: "var(--fill-2)",
                      border: "0.5px solid var(--separator)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- external stay gallery photo */}
                    <img
                      src={photoUrl}
                      alt={`${card.stay.name} photo ${index + 1}`}
                      onError={() =>
                        setFailedStayPhotos((prev) => ({
                          ...prev,
                          [photoUrl]: true,
                        }))
                      }
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {card.stay.highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {card.stay.highlights.map((highlight) => (
                  <span
                    key={highlight}
                    className="rounded-full px-2.5 py-1 t-caption-1 font-medium"
                    style={{
                      background: "var(--bg-grouped)",
                      color: "var(--label-2)",
                      border: "0.5px solid var(--separator)",
                    }}
                  >
                    {highlight}
                  </span>
                ))}
              </div>
            )}

            <div className="t-caption-1 t-secondary">
              Check-in {card.stay.checkIn} · Check-out {card.stay.checkOut} ·{" "}
              {card.stay.price.sourceLabel} ·{" "}
              {formatCheckedTime(card.stay.price.checkedAt)}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {directStayLink && (
                <a
                  href={directStayLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn apple-btn--prominent text-[0.9375rem] no-underline"
                  style={{ padding: "0 16px" }}
                >
                  <span>
                    {isAirbnbDirect
                      ? "Open Exact Airbnb Listing"
                      : "Book This Property"}
                  </span>
                  <ExternalLink
                    className="h-3.5 w-3.5"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </a>
              )}

              {secondaryStayLinks.map((link) => (
                <a
                  key={`${link.provider}-${link.url}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn apple-btn--tinted text-[0.9375rem] no-underline"
                  style={{ padding: "0 14px" }}
                >
                  <span>{link.provider}</span>
                  <ExternalLink
                    className="h-3.5 w-3.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </section>

          {/* Day-by-Day Plan & Activities */}
          <section aria-labelledby={`${titleId}-plan`} className="space-y-2.5">
            <div className="px-2 flex items-center justify-between">
              <h3
                id={`${titleId}-plan`}
                className="t-footnote font-semibold uppercase tracking-wide t-secondary"
              >
                Day-by-Day Plan &amp; Activities
              </h3>
              <span className="t-caption-1 t-secondary">
                {card.dayByDay.length} days
              </span>
            </div>

            {card.activities.length === 0 && (
              <div
                className="rounded-[18px] px-4 py-3 flex items-center gap-2.5"
                style={{
                  background: "var(--bg-cell)",
                  border: "0.5px solid var(--separator)",
                }}
              >
                <Ticket
                  className="h-4 w-4 shrink-0 t-secondary"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="t-footnote t-secondary">
                  Bookable activities were excluded per your trip brief.
                </span>
              </div>
            )}

            <div className="space-y-3">
              {card.dayByDay.map((day) => {
                const dayActivities = card.activities.filter(
                  (act) =>
                    day.activityIds.includes(act.id) || act.day === day.day
                );

                return (
                  <div key={day.day} className="apple-card p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="t-caption-1 font-semibold uppercase tracking-wide t-accent">
                          Day {day.day}
                        </span>
                        <h4 className="t-headline">{day.title}</h4>
                      </div>
                    </div>

                    {day.neighborhoods.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 t-caption-1 t-secondary">
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span>{day.neighborhoods.join(" · ")}</span>
                      </div>
                    )}

                    <p className="t-subhead leading-relaxed t-secondary">
                      {day.summary}
                    </p>

                    {dayActivities.length > 0 && (
                      <div
                        className="pt-2.5 space-y-2.5"
                        style={{ borderTop: "0.5px solid var(--separator)" }}
                      >
                        {dayActivities.map((act) => (
                          <div
                            key={act.id}
                            className="rounded-[14px] p-3 space-y-2"
                            style={{ background: "var(--bg-grouped)" }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="t-caption-1 font-semibold t-secondary">
                                  {act.timeOfDay} · {act.durationText}
                                </div>
                                <div className="t-subhead font-semibold">
                                  {act.title}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="t-subhead font-semibold tabular-nums">
                                  {formatMoney(
                                    act.price.amount,
                                    act.price.currency
                                  )}
                                </div>
                              </div>
                            </div>

                            <p className="t-footnote t-secondary">
                              {act.description}
                            </p>

                            <div className="t-caption-2 t-secondary">
                              {act.price.sourceLabel} ·{" "}
                              {formatCheckedTime(act.price.checkedAt)}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {act.bookingLinks.map((link) => (
                                <a
                                  key={`${act.id}-${link.provider}-${link.url}`}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="apple-btn apple-btn--tinted text-[0.875rem] no-underline"
                                  style={{ padding: "0 12px" }}
                                >
                                  <span>Book Activity · {link.provider}</span>
                                  <ExternalLink
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                </a>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Grounded Sources & Honesty Footer */}
          <section className="apple-card p-4 space-y-3">
            {card.sources.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                  Grounded Sources
                </h3>
                <div className="divide-y divide-[var(--separator)]">
                  {card.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] items-center justify-between gap-2 py-2 t-footnote font-medium no-underline"
                      style={{ color: "var(--accent-text)" }}
                    >
                      <span className="truncate">{src.title || src.url}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div
              className="rounded-[12px] p-3 flex items-start gap-2.5"
              style={{ background: "var(--fill-2)" }}
            >
              <ShieldAlert
                className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
                strokeWidth={2}
                aria-hidden="true"
              />
              <p className="t-caption-1 t-secondary leading-relaxed">
                {formatCheckedTime(card.checkedAt)} — No reservations or fares
                are held. Verify final totals on partner booking pages before
                checkout.
              </p>
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <footer
          className="shrink-0 px-4 py-3 flex items-center gap-3"
          style={{
            background: "var(--bg-cell)",
            borderTop: "0.5px solid var(--separator)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
          }}
        >
          {source === "discover" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPass?.(card);
                }}
                className="apple-btn apple-btn--tinted flex-1"
                style={{ color: "var(--red-text)" }}
              >
                <X className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
                <span>Pass</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSave?.(card);
                }}
                className="apple-btn apple-btn--prominent flex-1"
              >
                <Heart
                  className="h-4.5 w-4.5"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <span>Save Trip</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCopySummary}
                className="apple-btn apple-btn--tinted flex-1"
              >
                {isCopied ? (
                  <>
                    <Check
                      className="h-4.5 w-4.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="h-4.5 w-4.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>Copy Summary</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRemove?.(card);
                }}
                className="apple-btn apple-btn--tinted flex-1"
                style={{ color: "var(--red-text)" }}
              >
                <Trash2
                  className="h-4.5 w-4.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>Remove</span>
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

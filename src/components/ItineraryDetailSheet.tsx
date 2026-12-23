"use client";

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BedDouble,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Plane,
  ShieldAlert,
  Star,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import {
  COMFORT_LABELS,
  ItineraryCard,
  PACE_LABELS,
  formatMoney,
  type UserApiKeys,
} from "@/types/travel";
import { FlightBookingActions } from "@/components/FlightBookingActions";
import { PlaceName } from "@/components/PlaceName";
import { PhotoCredit, PlacePhoto } from "@/components/PlacePhoto";
import { placeColor } from "@/lib/constants/images";
import { formatPrice } from "@/lib/pricing/price";
import {
  describeStay,
  formatDateRange,
  formatDayLabel,
  formatFlightStopsLabel,
  formatPriceSource,
  hasEstimates,
  formatItinerarySummaryText,
  getActivitiesTotal,
  getBudgetFit,
  describeCardPrice,
  getPriceRanges,
  getStayOptions,
} from "@/components/cardHelpers";

interface ItineraryDetailSheetProps {
  card: ItineraryCard | null;
  source: "deck" | "saved";
  apiKeys: UserApiKeys;
  /** Finding the seller of a live fare needs a session. */
  canLookUpFares: boolean;
  onClose: () => void;
  onPass?: (card: ItineraryCard) => void;
  onSave?: (card: ItineraryCard) => void;
  onRemove?: (card: ItineraryCard) => void;
  /** No prices with a flight in them, for someone who did not say where from. */
  hideFlight?: boolean;
  /** Buttons of its own in place of the usual ones, given the trip as chosen. */
  footer?: (chosen: ItineraryCard) => React.ReactNode;
}

const nameSize = (width: number) => (width > 600 ? 112 : 80);

export function ItineraryDetailSheet({
  card,
  source,
  apiKeys,
  canLookUpFares,
  onClose,
  onPass,
  onSave,
  onRemove,
  hideFlight = false,
  footer,
}: ItineraryDetailSheetProps) {
  const titleId = useId();
  const isOpen = card !== null;
  const closeRef = useRef<HTMLButtonElement>(null);

  // Closing puts the focus back on what opened the details.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [isOpen]);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [failedStayPhotos, setFailedStayPhotos] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedStayByCardId, setSelectedStayByCardId] = useState<
    Record<string, number>
  >({});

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

  const stayOptions = useMemo(() => (card ? getStayOptions(card) : []), [card]);

  if (!card) return null;

  const matchedStayIndex = stayOptions.findIndex(
    (opt) => opt.name === card.stay.name
  );
  const defaultStayIndex =
    matchedStayIndex >= 0
      ? matchedStayIndex
      : Math.min(1, Math.max(0, stayOptions.length - 1));
  const rawStayIndex = selectedStayByCardId[card.id] ?? defaultStayIndex;
  const activeStayIndex = Math.min(
    Math.max(0, rawStayIndex),
    Math.max(0, stayOptions.length - 1)
  );
  const selectedStay = stayOptions[activeStayIndex] ?? card.stay;

  const ranges = getPriceRanges(card, selectedStay);
  const activitiesTotal = getActivitiesTotal(card);
  const hasActivities = card.activities.length > 0;
  const selectedExclTotal = Math.round(
    card.flight.price.amount + selectedStay.price.amount
  );
  const selectedInclTotal = Math.round(selectedExclTotal + activitiesTotal);
  const budgetFit = getBudgetFit(card, selectedStay);
  const cheapestStay = stayOptions.reduce((best, stay) =>
    stay.price.amount < best.price.amount ? stay : best
  );
  const cheapestFit = getBudgetFit(card, cheapestStay);
  const isCopied = copiedId === card.id;
  // Airline, number and times are only real when the fare was looked up.
  const isLiveFlight = card.flight.price.basis !== "estimate";
  const isEstimatedStay = selectedStay.price.basis === "estimate";

  const visibleStayPhotos = (selectedStay.photos ?? []).filter(
    (url) => !failedStayPhotos[url]
  );

  const singleFlightLink = card.flight.bookingLinks[0];
  const singleStayLink =
    selectedStay.bookingLinks[0] ??
    (selectedStay.directListingUrl
      ? {
          provider: selectedStay.directListingUrl.includes("airbnb")
            ? "Airbnb"
            : "Booking.com",
          label: selectedStay.directListingUrl.includes("airbnb")
            ? "Book on Airbnb"
            : "Book Stay",
          url: selectedStay.directListingUrl,
          kind: "direct" as const,
        }
      : undefined);

  const updatedCardForSelection: ItineraryCard = {
    ...card,
    stay: selectedStay,
    estimatedTotal: selectedInclTotal,
    ...(card.budgetDelta !== undefined
      ? {
          budgetDelta: Math.round(
            card.estimatedTotal + card.budgetDelta - selectedInclTotal
          ),
        }
      : {}),
  };

  const handleCopySummary = async () => {
    const text = formatItinerarySummaryText(card, selectedStay);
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
        className="relative z-10 flex w-full max-w-[720px] max-h-[94dvh] flex-col overflow-hidden"
        style={{ background: "var(--bg-grouped)", color: "var(--label)" }}
      >
        <div className="flex-1 overflow-y-auto pb-5">
          <div
            className="place"
            style={{ "--place": placeColor(card) } as React.CSSProperties}
          >
            <div className="flex items-center justify-between gap-3 pl-4 pr-1">
              <p className="min-w-0 truncate t-subhead font-semibold">
                {card.destinationCountry},{" "}
                {formatDateRange(card.resolvedStartDate, card.resolvedEndDate)}
              </p>
              <button
                type="button"
                onClick={onClose}
                ref={closeRef}
                aria-label="Close trip details"
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center -outline-offset-4 cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
            <PlacePhoto card={card} width={1280} className="aspect-[16/9] w-full" />
            <PhotoCredit card={card} />
            <div className="px-4 pb-4 pt-3">
              <PlaceName id={titleId} name={card.destinationCity} maxSize={nameSize} />
              <p className="mt-1 t-body font-medium">{card.tagline}</p>

              {hideFlight ? (
                <p className="mt-4 t-subhead">
                  {card.stay.nights} {card.stay.nights === 1 ? "night" : "nights"}.
                  No price with a flight, as Drift does not know where you start.
                </p>
              ) : (
                <>
                  <p className="mt-4 t-title-1 tabular-nums">{ranges.exclRangeLabel}</p>
                  <p className="t-footnote t-secondary">{describeCardPrice(card)}</p>
                  {hasActivities && (
                    <p className="t-footnote t-secondary tabular-nums">
                      {ranges.inclRangeLabel} with everything in the day plan
                    </p>
                  )}
                  {stayOptions.length > 1 && !isEstimatedStay && (
                    <p className="t-footnote t-secondary tabular-nums">
                      With the stay chosen below:{" "}
                      {formatMoney(selectedExclTotal, card.currency)}
                    </p>
                  )}
                  {budgetFit && (
                    <p className="mt-1 t-subhead font-semibold tabular-nums">
                      With the stay chosen below: {budgetFit}.
                      {cheapestFit !== budgetFit && ` With the cheapest one: ${cheapestFit}.`}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="space-y-5 px-4 pt-5">
          <dl className="space-y-4">
            {!hideFlight && (
              <div>
                <dt className="t-title-3">Why this one</dt>
                <dd className="t-body">
                  {card.whyThisFits}
                  {card.isWildcard && card.wildcardReason
                    ? ` ${card.wildcardReason}`
                    : ""}
                </dd>
              </div>
            )}
            <div>
              <dt className="t-title-3">The catch</dt>
              <dd className="t-body">{card.honestTradeOff}</dd>
            </div>
            <div>
              <dt className="t-title-3">Pace</dt>
              <dd className="t-body">{PACE_LABELS[card.pace]}</dd>
            </div>
          </dl>

          {/* Bookable Flight Card */}
          {!hideFlight && (
            <section
              aria-labelledby={`${titleId}-flight`}
              className="apple-card p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {card.flight.airlineLogoUrl &&
                  failedLogoUrl !== card.flight.airlineLogoUrl ? (
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] p-1"
                      style={{
                        background: "#ffffff",
                        border: "1px solid var(--separator)",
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
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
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
                        {isLiveFlight
                          ? [card.flight.airline, card.flight.flightNumber]
                              .filter(Boolean)
                              .join(" ")
                          : "Flight"}
                      </h3>
                      {isLiveFlight && (
                        <span
                          className="rounded-[var(--radius-sm)] px-2 py-0.5 t-caption-2 font-semibold"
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
                      {card.flight.originIata} → {card.flight.destinationIata},{" "}
                      {isLiveFlight
                        ? `${formatFlightStopsLabel(card.flight.stops)}, ${card.flight.durationText}`
                        : card.flight.durationText}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="t-headline tabular-nums">
                    {formatPrice(card.flight.price)}
                  </div>
                  <div className="t-caption-2 t-secondary">
                    {isLiveFlight
                      ? "live round-trip"
                      : "estimated round-trip"}
                  </div>
                </div>
              </div>

              {isLiveFlight && (card.flight.departureTime || card.flight.arrivalTime) && (
                <div
                  className="rounded-[var(--radius-sm)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 t-subhead font-semibold tabular-nums"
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

              <div className="t-caption-1 t-secondary">
                {formatDateRange(card.flight.departureDate, card.flight.returnDate)} ·{" "}
                {formatPriceSource(card.flight.price)}
              </div>

              <FlightBookingActions
                key={card.id}
                apiKeys={apiKeys}
                currency={card.flight.price.currency}
                lookup={canLookUpFares ? card.flight.bookingLookup : undefined}
                searchLink={singleFlightLink}
              />
            </section>
          )}

          {/* Bookable Stay Picker (3 Options) & Single Booking Link */}
          <section
            aria-labelledby={`${titleId}-stay`}
            className="apple-card p-4 space-y-3.5"
          >
            {stayOptions.length > 1 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="t-caption-1 font-semibold t-secondary">
                    Choose a stay
                  </span>
                  <span className="t-caption-1 t-secondary tabular-nums">
                    {ranges.stayRangeLabel}
                  </span>
                </div>
                <div
                  className="grid grid-cols-1 gap-2"
                  role="radiogroup"
                  aria-label="Accommodation options"
                >
                  {stayOptions.map((option, idx) => {
                    const isSelected = idx === activeStayIndex;
                    const tierLabel = option.comfortLevel
                      ? COMFORT_LABELS[option.comfortLevel]
                      : stayOptions.length === 3
                        ? idx === 0
                          ? "Smart Value"
                          : idx === 1
                            ? "Boutique Pick"
                            : "Elevated Stay"
                        : idx === 0
                          ? "Value Option"
                          : `Option ${idx + 1}`;

                    return (
                      <button
                        key={`${option.name}-${idx}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() =>
                          setSelectedStayByCardId((prev) => ({
                            ...prev,
                            [card.id]: idx,
                          }))
                        }
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-left transition-colors cursor-pointer"
                        style={{
                          background: "var(--bg-grouped)",
                          border: isSelected
                            ? "1.5px solid var(--accent-fill)"
                            : "1px solid var(--separator)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="t-caption-2 font-semibold"
                              style={{
                                color: isSelected
                                  ? "var(--accent-text)"
                                  : "var(--label-2)",
                              }}
                            >
                              {tierLabel}
                            </span>
                            {typeof option.rating === "number" &&
                              option.rating > 0 && (
                                <span className="inline-flex items-center gap-0.5 t-caption-2 font-semibold t-secondary tabular-nums">
                                  <Star
                                    className="h-3 w-3 fill-current"
                                    style={{ color: "var(--orange-text)" }}
                                    aria-hidden="true"
                                  />
                                  {option.rating.toFixed(1)}
                                </span>
                              )}
                          </div>
                          <div className="t-subhead font-semibold truncate">
                            {option.comfortLevel
                              ? option.neighborhood
                              : option.name}
                          </div>
                          <div className="t-caption-2 t-secondary truncate">
                            {describeStay(option)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="t-subhead font-bold">
                              {formatPrice(option.price)}
                            </div>
                            <div className="t-caption-2 t-secondary">
                              {option.price.basis === "estimate" && "about "}
                              {formatMoney(
                                option.nightlyRate,
                                option.price.currency
                              )}
                              /n
                            </div>
                          </div>
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded-full"
                            style={{
                              background: isSelected
                                ? "var(--accent-fill)"
                                : "var(--fill-2)",
                              color: isSelected ? "#ffffff" : "transparent",
                            }}
                            aria-hidden="true"
                          >
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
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
                      {selectedStay.name}
                    </h3>
                    {selectedStay.isLivePrice && (
                      <span
                        className="rounded-[var(--radius-sm)] px-2 py-0.5 t-caption-2 font-semibold"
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
                    {describeStay(selectedStay)}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="t-headline tabular-nums">
                  {formatPrice(selectedStay.price)}
                </div>
                <div className="t-caption-2 tabular-nums t-secondary">
                  {selectedStay.nights}n ·{" "}
                  {(selectedStay.rooms ?? 1) > 1 &&
                    `${selectedStay.rooms} rooms · `}
                  {isEstimatedStay && "about "}
                  {formatMoney(
                    selectedStay.nightlyRate,
                    selectedStay.price.currency
                  )}
                  /night
                </div>
              </div>
            </div>

            {/* Stay Rating & Badges */}
            {(typeof selectedStay.rating === "number" ||
              (selectedStay.badges && selectedStay.badges.length > 0)) && (
              <div className="flex flex-wrap items-center gap-2">
                {typeof selectedStay.rating === "number" &&
                  selectedStay.rating > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 t-caption-1 font-semibold tabular-nums"
                    style={{
                      background: "var(--bg-grouped)",
                      border: "1px solid var(--separator)",
                    }}
                  >
                    <Star
                      className="h-3.5 w-3.5 fill-current"
                      style={{ color: "var(--orange-text)" }}
                      aria-hidden="true"
                    />
                    <span>{selectedStay.rating.toFixed(2)}</span>
                    {typeof selectedStay.reviewCount === "number" &&
                      selectedStay.reviewCount > 0 && (
                        <span className="t-secondary font-normal">
                          ({selectedStay.reviewCount.toLocaleString("en-US")}{" "}
                          reviews)
                        </span>
                      )}
                  </span>
                )}

                {selectedStay.badges?.map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 t-caption-1 font-semibold"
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
                aria-label={`${selectedStay.name} photos`}
              >
                {visibleStayPhotos.map((photoUrl, index) => (
                  <div
                    key={photoUrl}
                    className="relative h-36 w-52 shrink-0 snap-start overflow-hidden rounded-[var(--radius-sm)]"
                    style={{
                      background: "var(--fill-2)",
                      border: "1px solid var(--separator)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- external stay gallery photo */}
                    <img
                      src={photoUrl}
                      alt={`${selectedStay.name} photo ${index + 1}`}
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

            {!selectedStay.comfortLevel && selectedStay.highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedStay.highlights.map((highlight) => (
                  <span
                    key={highlight}
                    className="rounded-[var(--radius-sm)] px-2.5 py-1 t-caption-1 font-medium"
                    style={{
                      background: "var(--bg-grouped)",
                      color: "var(--label-2)",
                      border: "1px solid var(--separator)",
                    }}
                  >
                    {highlight}
                  </span>
                ))}
              </div>
            )}

            <div className="t-caption-1 t-secondary">
              {formatDateRange(selectedStay.checkIn, selectedStay.checkOut)} ·{" "}
              {formatPriceSource(selectedStay.price)}
            </div>

            {singleStayLink && (
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={singleStayLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn apple-btn--prominent text-[0.9375rem] no-underline"
                  style={{ padding: "0 16px" }}
                >
                  <span>{singleStayLink.label || "Book Stay"}</span>
                  <ExternalLink
                    className="h-3.5 w-3.5"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </a>
              </div>
            )}
          </section>

          {/* Day-by-Day Plan & Activities */}
          <section aria-labelledby={`${titleId}-plan`} className="space-y-2.5">
            <div className="px-2 flex items-center justify-between">
              <h3
                id={`${titleId}-plan`}
                className="t-footnote font-semibold t-secondary"
              >
                Day by day
              </h3>
              <span className="t-caption-1 t-secondary">
                {card.stay.nights} {card.stay.nights === 1 ? "night" : "nights"}
              </span>
            </div>

            {card.activities.length === 0 && (
              <div
                className="rounded-[var(--radius-lg)] px-4 py-3 flex items-center gap-2.5"
                style={{
                  background: "var(--bg-cell)",
                  border: "1px solid var(--separator)",
                }}
              >
                <Ticket
                  className="h-4 w-4 shrink-0 t-secondary"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="t-footnote t-secondary">
                  You switched off things to do, so none are planned.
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
                        <span className="t-caption-1 font-semibold t-accent">
                          {formatDayLabel(day)}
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
                        style={{ borderTop: "1px solid var(--separator)" }}
                      >
                        {dayActivities.map((act) => (
                          <div
                            key={act.id}
                            className="rounded-[var(--radius-sm)] p-3 space-y-2"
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
                                  {formatPrice(act.price)}
                                </div>
                              </div>
                            </div>

                            <p className="t-footnote t-secondary">
                              {act.description}
                            </p>

                            <div className="t-caption-2 t-secondary">
                              {formatPriceSource(act.price)}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {act.bookingLinks.slice(0, 1).map((link) => (
                                <a
                                  key={`${act.id}-${link.provider}-${link.url}`}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="apple-btn apple-btn--tinted text-[0.875rem] no-underline"
                                  style={{ padding: "0 12px" }}
                                >
                                  <span>Look it up</span>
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
                <h3 className="t-caption-1 font-semibold t-secondary">
                  Read more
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
              className="rounded-[var(--radius-sm)] p-3 flex items-start gap-2.5"
              style={{ background: "var(--fill-2)" }}
            >
              <ShieldAlert
                className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
                strokeWidth={2}
                aria-hidden="true"
              />
              <p className="t-caption-1 t-secondary leading-relaxed">
                {hasEstimates(card) &&
                  "Estimated prices are rough ranges, not offers. "}
                Nothing is reserved. Check the final price on the booking site
                before you pay.
              </p>
            </div>
          </section>
          </div>
        </div>

        {/* Sticky Footer */}
        <footer
          className="shrink-0 px-4 py-3 flex items-center gap-2"
          style={{
            background: "var(--bg-cell)",
            borderTop: "1px solid var(--separator)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
          }}
        >
          {footer ? (
            footer(updatedCardForSelection)
          ) : source !== "saved" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPass?.(card);
                }}
                className="apple-btn apple-btn--outline flex-1"
              >
                <span>Pass</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSave?.(updatedCardForSelection);
                }}
                className="apple-btn apple-btn--prominent flex-1"
              >
                <span>Save</span>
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
                    <span>Copy summary</span>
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

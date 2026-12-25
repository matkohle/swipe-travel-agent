"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  BedDouble,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  MessageCircle,
  Loader2,
  Plane,
  Play,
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
  CLIMATE_LABELS,
  ItineraryCard,
  PACE_LABELS,
  formatMoney,
  type AIProviderChoice,
  type UserApiKeys,
} from "@/types/travel";
import { FlightBookingActions } from "@/components/FlightBookingActions";
import {
  formatDateRange,
  formatDayLabel,
  formatFlightStopsLabel,
  formatItinerarySummaryText,
  getActivitiesTotal,
  getBudgetStatus,
  getLiveGroundingBadge,
  getPriceRanges,
  formatPriceSource,
  getStayOptions,
  showPrice,
  showUsualRange,
} from "@/components/cardHelpers";
import { PhotoCredit, PlacePhoto } from "@/components/PlacePhoto";
import { TripChat } from "@/components/TripChat";
import { TripReveal } from "@/components/TripReveal";
import { Age } from "@/components/SearchStatus";
import { useBackToClose } from "@/components/useBackToClose";
import { useSheetFocus } from "@/components/useSheetFocus";
import { buildStaySearchLinks } from "@/lib/booking/links";
import { downloadFile } from "@/lib/browser/downloadFile";
import { useIsWide } from "@/lib/browser/useIsWide";
import { roomsFor } from "@/lib/pricing/stay";
import { calendarFileName, tripCalendar } from "@/lib/trip/calendar";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import { useLivePrices } from "@/lib/trip/useLivePrices";

interface ItineraryDetailSheetProps {
  card: ItineraryCard | null;
  /** "together" shows a trip from a shared round, with its own buttons. */
  source: "discover" | "search" | "saved" | "together";
  apiKeys: UserApiKeys;
  provider?: AIProviderChoice;
  hasAiKey?: boolean;
  /** Prices are only looked up for people who are signed in and online. */
  canCheckPrices: boolean;
  /** Whose checked prices are remembered in this browser. */
  accountEmail?: string;
  /** Called with real prices, another hotel or a changed plan. */
  onUpdate: (card: ItineraryCard) => void;
  onOpenKeys?: () => void;
  /** Plays the reveal first and shows the details after it. */
  startsWithReveal?: boolean;
  onRevealEnd?: () => void;
  startsWithChat?: boolean;
  /** Hidden while it is not known where the person departs. */
  hideFlight?: boolean;
  footer?: (card: ItineraryCard) => React.ReactNode;
  onClose: () => void;
  onPass?: (card: ItineraryCard) => void;
  onSave?: (card: ItineraryCard) => void;
  onRemove?: (card: ItineraryCard) => void;
}

export function ItineraryDetailSheet({
  card,
  source,
  apiKeys,
  provider = "auto",
  hasAiKey = false,
  canCheckPrices,
  accountEmail,
  onUpdate,
  onOpenKeys,
  startsWithReveal = false,
  onRevealEnd,
  startsWithChat = false,
  hideFlight = false,
  footer,
  onClose,
  onPass,
  onSave,
  onRemove,
}: ItineraryDetailSheetProps) {
  const titleId = useId();
  const [isReplaying, setIsReplaying] = useState(false);
  const isRevealing = startsWithReveal || isReplaying;
  const endReveal = () => {
    setIsReplaying(false);
    if (startsWithReveal) onRevealEnd?.();
  };
  const isWide = useIsWide();
  const hasChat = onOpenKeys !== undefined;
  /** What was chosen for this trip, else how it was opened. */
  const [chatChoice, setChatChoice] = useState<{ cardId: string; isOpen: boolean } | null>(null);
  const isChatOpen =
    hasChat &&
    (chatChoice && chatChoice.cardId === card?.id ? chatChoice.isOpen : startsWithChat);
  const openChat = (isOpen: boolean) => card && setChatChoice({ cardId: card.id, isOpen });
  const [calendarNote, setCalendarNote] = useState("");
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [failedStayPhotos, setFailedStayPhotos] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const priceCheck = useLivePrices({
    card,
    apiKeys,
    isAllowed: canCheckPrices,
    accountEmail,
    onChecked: onUpdate,
  });
  const closeRef = useSheetFocus<HTMLButtonElement>(card !== null);
  useBackToClose(card !== null, onClose);
  useBackToClose(card !== null && isChatOpen && !isWide, () => openChat(false));
  useBackToClose(card !== null && isRevealing, endReveal);

  useEffect(() => {
    if (!card) return;
    const handleKey = (e: KeyboardEvent) => {
      const isTyping = e.target instanceof HTMLInputElement;
      if (e.key === "Escape" && !e.defaultPrevented && !isTyping) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [card, onClose]);

  const stayOptions = useMemo(() => (card ? getStayOptions(card) : []), [card]);

  if (!card) return null;

  const selectedStay = card.stay;
  const activeStayIndex = stayOptions.findIndex((option) => option.name === selectedStay.name);

  const ranges = getPriceRanges(card);
  const activitiesTotal = getActivitiesTotal(card);
  const hasActivities = card.activities.length > 0;
  const selectedExclTotal = Math.round(
    card.flight.price.amount + selectedStay.price.amount
  );
  const selectedInclTotal = Math.round(selectedExclTotal + activitiesTotal);
  const budgetStatus = getBudgetStatus(card, selectedInclTotal);
  const groundingBadge = getLiveGroundingBadge(card);
  const isCopied = copiedId === card.id;
  const guestLabel =
    card.travelers === 1 ? "1 guest" : `${card.travelers} guests`;
  const stopsLabel = formatFlightStopsLabel(card.flight.stops);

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

  const staySearchLinks = buildStaySearchLinks({
    city: card.destinationCity,
    country: card.destinationCountry,
    checkIn: card.resolvedStartDate,
    checkOut: card.resolvedEndDate,
    travelers: card.travelers,
    rooms: roomsFor(card.travelers),
    currency: card.currency,
  });

  const addToCalendar = () => {
    try {
      downloadFile(
        new Blob([tripCalendar(card)], { type: "text/calendar;charset=utf-8" }),
        calendarFileName(card)
      );
      setCalendarNote("Calendar file made. Open it to add the trip.");
    } catch {
      setCalendarNote("This browser did not let Drift make the file.");
    }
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
        className={`relative z-10 flex w-full ${
          hasChat ? "max-w-[700px] min-[1080px]:max-w-[1100px]" : "max-w-[700px]"
        } h-[92dvh] flex-col rounded-t-[24px] sm:rounded-[24px] overflow-clip shadow-2xl`}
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
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="t-headline truncate">
                {card.destinationCity}, {card.destinationCountry}
              </h2>
              <p className="t-caption-1 t-secondary truncate">
                {formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} ·{" "}
                {card.durationDays}d · {guestLabel}
              </p>
            </div>
            <button
              ref={closeRef}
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

        <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
        {/* Scrollable Content Layer */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Hero Header & Total Cost Card */}
          <div className="apple-card overflow-hidden">
            <div
              className="relative aspect-[16/9] w-full overflow-hidden"
              style={{ background: card.heroAccentColor || "#1c1c1e" }}
            >
              <PlacePhoto card={card} width={1280} className="h-full w-full" />
              {!hideFlight && (
                <button
                  type="button"
                  onClick={() => setIsReplaying(true)}
                  className="glass--clear absolute right-3 top-3 z-10 inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 t-subhead font-semibold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
                  Play reveal
                </button>
              )}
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

            <div className="p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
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
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="t-title-2 tabular-nums font-bold">
                    {hideFlight ? ranges.stayRangeLabel : ranges.exclRangeLabel}
                  </span>
                  <span className="t-footnote t-secondary">
                    {hideFlight ? "for the stay" : "excl. activities"}
                  </span>
                </div>
                {hasActivities && !hideFlight && (
                  <div className="mt-0.5 t-caption-1 t-secondary tabular-nums font-medium">
                    {ranges.inclRangeLabel} incl. activities
                  </div>
                )}
                {stayOptions.length > 1 && !hideFlight && (
                  <div className="mt-1 t-caption-1 t-secondary tabular-nums">
                    With the chosen stay: {formatMoney(selectedExclTotal, card.currency)}
                    {hasActivities
                      ? ` excl. · ${formatMoney(selectedInclTotal, card.currency)} incl. activities`
                      : ""}
                  </div>
                )}
              </div>

              {budgetStatus && !hideFlight && (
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
              )}
              <div className="basis-full space-y-1">
                <p role="status" className="flex flex-wrap items-center gap-x-2 t-caption-1 t-secondary">
                  {priceCheck.status === "checking" && (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Checking real prices on Kiwi.com and trivago…
                    </>
                  )}
                  {priceCheck.status === "failed" &&
                    (priceCheck.checkedAt
                      ? "No answer from the price search right now. You see the earlier prices."
                      : "No answer from the price search right now, so these are estimates.")}
                  {priceCheck.status !== "checking" && priceCheck.checkedAt && (
                    <span>
                      Prices checked <Age iso={priceCheck.checkedAt} />.
                    </span>
                  )}
                  {canCheckPrices &&
                    (priceCheck.status === "failed" ||
                      (priceCheck.status === "idle" && priceCheck.checkedAt)) && (
                      <button
                        type="button"
                        onClick={priceCheck.checkAgain}
                        className="min-h-[44px] font-semibold cursor-pointer"
                        style={{ color: "var(--accent-text)" }}
                      >
                        Check again
                      </button>
                    )}
                </p>
                <PhotoCredit card={card} />
              </div>
            </div>
          </div>

          {hasChat && !isWide && (
            <button
              type="button"
              onClick={() => openChat(true)}
              className="apple-card flex min-h-[56px] w-full items-center gap-3 px-4 text-left cursor-pointer"
            >
              <MessageCircle
                className="h-5 w-5 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 t-subhead">
                <span className="block font-semibold">Ask or change something</span>
                <span className="block t-caption-1 t-secondary">
                  More hotels, other dates, questions about {card.destinationCity}
                </span>
              </span>
            </button>
          )}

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
                    {card.flight.originIata} → {card.flight.destinationIata}
                    {card.flight.stops !== undefined ? ` · ${stopsLabel}` : ""} ·{" "}
                    {card.flight.durationText}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="t-headline tabular-nums">
                  {showPrice(card.flight.price)}
                </div>
                <div className="t-caption-2 t-secondary">
                  {showUsualRange(card.flight.price) ?? "round trip, everyone"}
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
              lookup={card.flight.bookingLookup}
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
                  <span className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
                    Choose Your Stay ({stayOptions.length} options)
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
                    const tierLabel =
                      option.seller ??
                      (option.price.basis === "estimate" ? "Price level" : "Hotel");

                    return (
                      <button
                        key={`${option.name}-${idx}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => onUpdate(withPickedHotel(card, option))}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors cursor-pointer"
                        style={{
                          background: "var(--bg-grouped)",
                          border: isSelected
                            ? "1.5px solid var(--accent-fill)"
                            : "0.5px solid var(--separator)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="t-caption-2 font-semibold uppercase tracking-wide"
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
                                  {option.ratingOutOf ? "/10" : ""}
                                </span>
                              )}
                          </div>
                          <div className="t-subhead font-semibold truncate">
                            {option.name}
                          </div>
                          <div className="t-caption-2 t-secondary truncate">
                            {option.comfortLevel
                              ? option.highlights[0]
                              : option.neighborhood}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="t-subhead font-bold">
                              {showPrice(option.price)}
                            </div>
                            <div className="t-caption-2 t-secondary">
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
                      {selectedStay.name}
                    </h3>
                    {selectedStay.isLivePrice && (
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
                    {selectedStay.comfortLevel
                      ? "Drift suggests a level and an area here, not a certain hotel."
                      : [selectedStay.neighborhood, selectedStay.seller && `sold by ${selectedStay.seller}`]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="t-headline tabular-nums">
                  {showPrice(selectedStay.price)}
                </div>
                <div className="t-caption-2 tabular-nums t-secondary">
                  {selectedStay.nights}n ·{" "}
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
                    <span>
                      {selectedStay.rating.toFixed(1)}
                      {selectedStay.ratingOutOf ? "/10" : ""}
                    </span>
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
                aria-label={`${selectedStay.name} photos`}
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

            {selectedStay.highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedStay.highlights.map((highlight) => (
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
              {formatDateRange(selectedStay.checkIn, selectedStay.checkOut)} · {formatPriceSource(selectedStay.price)}
              {showUsualRange(selectedStay.price)
                ? `, ${showUsualRange(selectedStay.price)}`
                : ""}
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
                {staySearchLinks.map((link) => (
                  <a
                    key={link.provider}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apple-btn apple-btn--tinted text-[0.9375rem] no-underline"
                    style={{ padding: "0 14px" }}
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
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
                {card.durationDays} {card.durationDays === 1 ? "night" : "nights"}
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
                    day.activityIds.includes(act.id)
                );

                return (
                  <div key={day.day} className="apple-card p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="t-caption-1 font-semibold uppercase tracking-wide t-accent">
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
                                  {showPrice(act.price)}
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
                                  <span>Look up tickets</span>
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
            <div className="space-y-1.5 px-2">
              <button
                type="button"
                onClick={addToCalendar}
                className="apple-btn apple-btn--tinted w-full"
              >
                <CalendarPlus className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
                Add to calendar
              </button>
              <p role="status" className="t-caption-1 t-secondary text-center">
                {calendarNote || "All-day entries, marked as ideas. Nothing is booked."}
              </p>
            </div>
          </section>

          {/* Grounded Sources & Honesty Footer */}
          <section className="apple-card p-4 space-y-3">
            {card.sources.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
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
              className="rounded-[12px] p-3 flex items-start gap-2.5"
              style={{ background: "var(--fill-2)" }}
            >
              <ShieldAlert
                className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
                strokeWidth={2}
                aria-hidden="true"
              />
              <p className="t-caption-1 t-secondary leading-relaxed">
                Nothing is reserved. Prices with “~” are estimates; the others were
                looked up at the time shown and can change. Meals and getting around are
                not included.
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
          {footer ? (
            footer(card)
          ) : source !== "saved" ? (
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
        {onOpenKeys && (
          <div
            className={
              isWide
                ? "w-[390px] shrink-0"
                : `absolute inset-0 z-20 ${isChatOpen ? "" : "pointer-events-none"}`
            }
            style={isWide ? { borderLeft: "0.5px solid var(--separator)" } : undefined}
          >
            <TripChat
              key={`${card.destinationIata}-chat`}
              card={card}
              apiKeys={apiKeys}
              provider={provider}
              hasAiKey={hasAiKey}
              isHidden={!isWide && !isChatOpen}
              onClose={isWide ? undefined : () => openChat(false)}
              onChangeTrip={onUpdate}
              onPickHotel={(hotel) => onUpdate(withPickedHotel(card, hotel))}
              onOpenKeys={onOpenKeys}
            />
          </div>
        )}
        </div>
      </div>
      {isRevealing && <TripReveal key={card.id} card={card} onClose={endReveal} />}
    </div>
  );
}

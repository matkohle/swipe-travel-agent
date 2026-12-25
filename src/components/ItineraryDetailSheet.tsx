"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BedDouble,
  CalendarDays,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Plane,
  Play,
  Route,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  ItineraryCard,
  formatMoney,
  type AIProviderChoice,
  type StaySummary,
  type UserApiKeys,
} from "@/types/travel";
import { FlightBookingActions } from "@/components/FlightBookingActions";
import {
  describeNights,
  describePeople,
  formatFlightStopsLabel,
  formatItinerarySummaryText,
  formatPlanDate,
  formatPriceSource,
  formatTripDates,
  getActivitiesTotal,
  getBudgetStatus,
  getStayOptions,
  getTripPrice,
  hasEstimates,
  showPrice,
  showUsualRange,
} from "@/components/cardHelpers";
import { WorldMap } from "@/components/map/WorldMap";
import { PhotoCredit, PlacePhoto } from "@/components/PlacePhoto";
import { NEW_CONVERSATION, TripChat, type Conversation } from "@/components/TripChat";
import { TripReveal } from "@/components/TripReveal";
import { Age } from "@/components/SearchStatus";
import { useBackToClose } from "@/components/useBackToClose";
import { useSheetFocus } from "@/components/useSheetFocus";
import { buildStaySearchLinks } from "@/lib/booking/links";
import { downloadFile } from "@/lib/browser/downloadFile";
import { useIsWide } from "@/lib/browser/useIsWide";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { AIRPORTS } from "@/lib/constants/airports";
import { roomsFor } from "@/lib/pricing/stay";
import { calendarFileName, tripCalendar } from "@/lib/trip/calendar";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import { useLivePrices } from "@/lib/trip/useLivePrices";

const RULE = { borderTop: "1px solid var(--separator)" };
const ROUND_ON_PHOTO =
  "flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#15181f] shadow-md cursor-pointer disabled:cursor-default";
const PILL_ON_PHOTO =
  "inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-white/60 bg-black/25 px-4 t-subhead font-semibold cursor-pointer disabled:cursor-default";
const LINK = "inline-flex min-h-[44px] items-center gap-1 t-subhead font-semibold no-underline";

/** "4 nights, Príncipe Real" for a hotel, what to expect for a price level. */
const describeOption = (stay: StaySummary) =>
  [describeNights(stay.nights), stay.comfortLevel ? stay.highlights[0] : stay.neighborhood]
    .filter(Boolean)
    .join(", ");

function StayRow({
  stay,
  isChosen,
  isOnly,
  onPick,
}: {
  stay: StaySummary;
  isChosen: boolean;
  isOnly: boolean;
  onPick: () => void;
}) {
  const content = (
    <>
      {isOnly ? (
        <BedDouble className="h-6 w-6 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      ) : (
        <span
          aria-hidden="true"
          className="h-[22px] w-[22px] shrink-0 rounded-full"
          style={
            isChosen
              ? { border: "7px solid var(--accent-fill)", background: "#ffffff" }
              : { border: "2px solid var(--label-3)" }
          }
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block t-headline !font-semibold line-clamp-2">{stay.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 t-subhead t-secondary">
          <span>{describeOption(stay)}</span>
          {typeof stay.rating === "number" && stay.rating > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star
                className="h-3.5 w-3.5 fill-current"
                style={{ color: "var(--orange-text)" }}
                aria-hidden="true"
              />
              {stay.rating.toFixed(1)}
              {stay.ratingOutOf ? "/10" : ""}
            </span>
          )}
          {stay.seller && <span>{stay.seller}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right t-headline tabular-nums">{showPrice(stay.price)}</span>
    </>
  );
  const look = "flex w-full items-center gap-4 px-4 py-3.5 text-left";
  if (isOnly) return <div className={look}>{content}</div>;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isChosen}
      onClick={onPick}
      className={`${look} rounded-[18px] cursor-pointer`}
      style={isChosen ? { background: "var(--chosen)" } : undefined}
    >
      {content}
    </button>
  );
}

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
  conversation?: Conversation;
  onConversation?: (update: (now: Conversation) => Conversation) => void;
  /** Opens the search for a stop on the way to this place. */
  onFindStop?: (card: ItineraryCard) => void;
  /** The bar of the app, on wide screens and over the photo. */
  topBar?: React.ReactNode;
  isSaved?: boolean;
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
  conversation = NEW_CONVERSATION,
  onConversation,
  onFindStop,
  topBar,
  isSaved = false,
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
  const hasChat = onOpenKeys !== undefined && onConversation !== undefined;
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

  const isOpen = card !== null;
  useEffect(() => {
    if (!isOpen) return;
    // The trip fills the window, so the page below must not scroll with it.
    const { style } = document.documentElement;
    const before = style.overflow;
    style.overflow = "hidden";
    return () => {
      style.overflow = before;
    };
  }, [isOpen]);

  const bookRef = useRef<HTMLElement>(null);
  const originIata = card?.flight.originIata;
  const destinationIata = card?.destinationIata;
  const mapWay = useMemo(() => {
    const way = [originIata, destinationIata].map((iata) => iata && AIRPORT_COORDINATES[iata]);
    return way[0] && way[1] ? [way[0], way[1]] : null;
  }, [originIata, destinationIata]);
  const mapRoutes = useMemo(() => (mapWay ? [{ way: mapWay }] : []), [mapWay]);
  const stayOptions = useMemo(() => (card ? getStayOptions(card) : []), [card]);

  if (!card) return null;

  const selectedStay = card.stay;
  const activeStayIndex = stayOptions.findIndex((option) => option.name === selectedStay.name);

  const price = getTripPrice(card);
  const activitiesTotal = Math.round(getActivitiesTotal(card));
  const budgetStatus = getBudgetStatus(card, Math.round(price.amount + activitiesTotal));
  const isCopied = copiedId === card.id;
  const originCity =
    AIRPORTS.find(({ iata }) => iata === card.flight.originIata)?.city ?? card.flight.originIata;
  const canSave = source === "discover" || source === "search";
  const isKept = isSaved || source === "saved";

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

  const showBooking = () => {
    if (priceCheck.status === "failed") priceCheck.checkAgain();
    bookRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
    bookRef.current?.focus({ preventScroll: true });
  };

  const save = () => {
    // In the search, saving a trip brings the next one.
    if (source === "search") onClose();
    onSave?.(card);
  };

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

  const heading = "t-title-2 pb-3";
  const flightAndHotel = (
    <section aria-labelledby={`${titleId}-costs`}>
      <h3 id={`${titleId}-costs`} className={heading}>
        {hideFlight ? "Where to stay" : "Flight and hotel"}
      </h3>
      {!hideFlight && (
        <div className="flex items-center gap-4 px-4 py-3.5" style={RULE}>
          {card.flight.airlineLogoUrl && failedLogoUrl !== card.flight.airlineLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- airline logo with fallback
            <img
              src={card.flight.airlineLogoUrl}
              alt=""
              onError={() => setFailedLogoUrl(card.flight.airlineLogoUrl ?? null)}
              className="h-6 w-6 shrink-0 rounded-[6px] bg-white object-contain"
            />
          ) : (
            <Plane className="h-6 w-6 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="t-headline !font-semibold">
              {card.flight.stops === undefined
                ? "Flight"
                : formatFlightStopsLabel(card.flight.stops)}{" "}
              from {originCity}
            </p>
            <p className="t-subhead t-secondary">
              Return,{" "}
              {[
                ...(card.flight.price.basis === "estimate"
                  ? []
                  : [
                      card.flight.airline,
                      card.flight.departureTime && card.flight.arrivalTime
                        ? `${card.flight.departureTime} → ${card.flight.arrivalTime}`
                        : null,
                    ]),
                card.flight.departureTime && card.flight.arrivalTime
                  ? null
                  : card.flight.durationText.replace(/^A/, "a"),
                card.flight.flightNumber,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <p className="shrink-0 t-headline tabular-nums">{showPrice(card.flight.price)}</p>
        </div>
      )}
      <div
        style={RULE}
        className="space-y-1 pt-1"
        {...(stayOptions.length > 1
          ? { role: "radiogroup", "aria-label": "Where to stay" }
          : {})}
      >
        {stayOptions.map((stay, index) => (
          <StayRow
            key={`${stay.name}-${index}`}
            stay={stay}
            isChosen={index === activeStayIndex}
            isOnly={stayOptions.length === 1}
            onPick={() => onUpdate(withPickedHotel(card, stay))}
          />
        ))}
      </div>

      {visibleStayPhotos.length > 0 && (
        <div
          className="scroll-row mt-3 flex gap-2.5"
          role="group"
          aria-label={`Photos of ${selectedStay.name}`}
        >
          {visibleStayPhotos.map((photoUrl, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- photo from the booking site
            <img
              key={photoUrl}
              src={photoUrl}
              alt={`${selectedStay.name}, photo ${index + 1}`}
              onError={() => setFailedStayPhotos((prev) => ({ ...prev, [photoUrl]: true }))}
              className="h-32 w-48 shrink-0 snap-start rounded-[16px] object-cover"
              style={{ background: "var(--fill-2)" }}
            />
          ))}
        </div>
      )}
      <p className="mt-3 t-footnote t-secondary">
        {selectedStay.comfortLevel
          ? "Drift suggests a level and an area here, not a certain hotel."
          : [...(selectedStay.badges ?? []), ...selectedStay.highlights].join(" · ")}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3" style={RULE}>
        <div className="pt-4">
          <p className="flex items-baseline gap-2 tabular-nums">
            <span className="t-title-1">
              {hideFlight ? showPrice(selectedStay.price) : price.label}
            </span>
            <span className="t-subhead t-secondary">for {describePeople(card.travelers)}</span>
          </p>
          {!hideFlight && (
            <p className="t-footnote tabular-nums">
              {activitiesTotal > 0 && (
                <span className="t-secondary">
                  {hasEstimates(card) ? "~" : ""}
                  {formatMoney(price.amount + activitiesTotal, card.currency)} with things to do
                </span>
              )}
              {activitiesTotal > 0 && budgetStatus && <span className="t-secondary"> · </span>}
              {budgetStatus && (
                <span
                  className="font-semibold"
                  style={{ color: budgetStatus.isOver ? "var(--orange-text)" : "var(--green-text)" }}
                >
                  {budgetStatus.label}
                </span>
              )}
            </p>
          )}
        </div>
        {isWide && (
          <button
            type="button"
            onClick={showBooking}
            className="apple-btn apple-btn--prominent mt-4 min-h-[52px] px-7"
          >
            Check prices and book
          </button>
        )}
      </div>
      <p role="status" className="mt-2 flex flex-wrap items-center gap-x-2 t-footnote t-secondary">
        {priceCheck.status === "checking" && (
          <>
            <Loader2
              className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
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
      <p className="mt-3 t-subhead">
        <b>Good to know:</b> <span className="t-secondary">{card.honestTradeOff}</span>
      </p>
      <p className="mt-2 t-subhead">
        <b>Why this one:</b> <span className="t-secondary">{card.whyThisFits}</span>
      </p>
      {card.isWildcard && (
        <p className="mt-2 t-subhead">
          <b>A surprise:</b>{" "}
          <span className="t-secondary">
            {card.wildcardReason ?? "This is not what you usually pick."}
          </span>
        </p>
      )}
    </section>
  );

  const booking = (
    <section
      ref={bookRef}
      tabIndex={-1}
      aria-labelledby={`${titleId}-book`}
      className="scroll-mt-6 rounded-[24px] p-5 outline-none"
      style={{ background: "var(--bg-grouped)" }}
    >
      <h3 id={`${titleId}-book`} className="t-title-3">
        Book it
      </h3>
      <p className="mt-1 t-footnote t-secondary">
        Nothing is reserved yet. You book with the seller and see the final price there.
      </p>
      {!hideFlight && (
        <div className="mt-4">
          <h4 className="t-subhead font-semibold">
            Flight, {showPrice(card.flight.price)}
          </h4>
          <p className="t-footnote t-secondary">
            {formatPriceSource(card.flight.price)}
            {showUsualRange(card.flight.price) ? `, ${showUsualRange(card.flight.price)}` : ""}
          </p>
          <FlightBookingActions
            key={card.id}
            apiKeys={apiKeys}
            currency={card.flight.price.currency}
            lookup={card.flight.bookingLookup}
            searchLink={singleFlightLink}
          />
        </div>
      )}
      <div className="mt-4">
        <h4 className="t-subhead font-semibold">
          {selectedStay.name}, {showPrice(selectedStay.price)}
        </h4>
        <p className="t-footnote t-secondary">
          {formatPriceSource(selectedStay.price)}
          {showUsualRange(selectedStay.price) ? `, ${showUsualRange(selectedStay.price)}` : ""}
        </p>
        {singleStayLink && (
          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href={singleStayLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-btn apple-btn--prominent text-[0.9375rem] no-underline"
              style={{ padding: "0 16px" }}
            >
              <span>{singleStayLink.label || "Book Stay"}</span>
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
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
      </div>
    </section>
  );

  const days = (
    <section aria-labelledby={`${titleId}-plan`}>
      <h3 id={`${titleId}-plan`} className={heading}>
        Your days
      </h3>
      <ol>
        {card.dayByDay.map((day) => {
          const things = card.activities.filter(({ id }) => day.activityIds.includes(id));
          return (
            <li
              key={day.day}
              className="grid grid-cols-[86px_minmax(0,1fr)] gap-x-3 py-3.5"
              style={RULE}
            >
              <p
                className="t-headline"
                style={{ color: "var(--accent-text)" }}
              >
                {formatPlanDate(card, day)}
              </p>
              <div className="min-w-0">
                <h4 className="t-headline !font-semibold">{day.title}</h4>
                <p className="t-subhead t-secondary">{day.summary}</p>
                {day.neighborhoods.length > 0 && (
                  <p className="t-footnote t-secondary">{day.neighborhoods.join(" · ")}</p>
                )}
                {things.map((thing) => (
                  <div key={thing.id} className="mt-2.5">
                    <p className="flex items-baseline justify-between gap-3 t-subhead">
                      <span className="font-semibold">{thing.title}</span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {showPrice(thing.price)}
                      </span>
                    </p>
                    <p className="t-footnote t-secondary">
                      {thing.timeOfDay}, {thing.durationText}. {thing.description}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 t-footnote t-secondary">
                      {thing.bookingLinks.slice(0, 1).map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={LINK}
                          style={{ color: "var(--accent-text)" }}
                        >
                          Look up tickets
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        </a>
                      ))}
                      <span>{formatPriceSource(thing.price)}</span>
                    </p>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      {card.activities.length === 0 && (
        <p className="pb-3 t-footnote t-secondary">
          Things with a ticket are left out, as you chose in your search.
        </p>
      )}

      {!hideFlight && mapWay && (
        <div className="relative mt-2 overflow-hidden rounded-[24px]">
          <WorldMap
            label={`The way from ${originCity} to ${card.destinationCity}`}
            ends={[
              { at: mapWay[0], name: originCity },
              { at: mapWay[1], name: card.destinationCity },
            ]}
            pins={[]}
            routes={mapRoutes}
            inset={{ top: 34, right: 110, bottom: onFindStop ? 66 : 34, left: 40 }}
            className="relative h-[220px]"
          />
          {onFindStop && (
            <button
              type="button"
              onClick={() => onFindStop(card)}
              className="absolute bottom-3 right-3 inline-flex min-h-11 items-center gap-2 rounded-[14px] px-4 t-subhead font-bold shadow-md cursor-pointer"
              style={{ background: "var(--bg-cell)", color: "var(--label)" }}
            >
              <Route className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
              Stop somewhere on the way?
            </button>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={addToCalendar}
          className="apple-btn apple-btn--outline text-[0.9375rem]"
        >
          <CalendarPlus className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
          Add to calendar
        </button>
        {source === "saved" && (
          <button
            type="button"
            onClick={handleCopySummary}
            className="apple-btn apple-btn--outline text-[0.9375rem]"
          >
            {isCopied ? (
              <Check className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Copy className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
            )}
            {isCopied ? "Copied" : "Copy summary"}
          </button>
        )}
        {canSave && !isKept && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onPass?.(card);
            }}
            className="apple-btn apple-btn--outline text-[0.9375rem]"
          >
            <X className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
            Not for me
          </button>
        )}
        {source === "saved" && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRemove?.(card);
            }}
            className="apple-btn apple-btn--outline text-[0.9375rem]"
            style={{ color: "var(--red-text)" }}
          >
            <Trash2 className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
            Remove
          </button>
        )}
      </div>
      <p role="status" className="mt-1.5 t-footnote t-secondary">
        {calendarNote || "The calendar gets all-day entries, marked as ideas."}
      </p>
    </section>
  );

  const smallPrint = (
    <section className="pt-4" style={RULE}>
      {card.sources.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-5 t-footnote">
          <span className="t-secondary">Read more:</span>
          {card.sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 font-semibold no-underline"
              style={{ color: "var(--accent-text)" }}
            >
              {source.title || source.url}
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </a>
          ))}
        </p>
      )}
      <p className="t-footnote t-secondary">
        Prices with “~” are estimates. The others were looked up at the time shown and can change.
        Meals and getting around are not included.
      </p>
      <PhotoCredit card={card} />
    </section>
  );

  const heart = (
    <Heart
      className={`h-5.5 w-5.5 ${isKept ? "fill-current" : ""}`}
      style={isKept && !isWide ? { color: "var(--accent-fill)" } : undefined}
      strokeWidth={2}
      aria-hidden="true"
    />
  );
  const heartLabel = isKept ? `${card.destinationCity} is saved` : `Save ${card.destinationCity}`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      style={{ background: "var(--bg)", color: "var(--label)" }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className="relative h-[44dvh] min-h-[300px] max-h-[430px] overflow-hidden min-[1080px]:h-[46dvh] min-[1080px]:min-h-[400px] min-[1080px]:max-h-[540px]"
          style={{ background: card.heroAccentColor }}
        >
          <PlacePhoto card={card} width={isWide ? 1920 : 1280} className="h-full w-full" />
          {isWide ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to bottom, rgba(10,13,20,0.62) 0, rgba(10,13,20,0) 180px), linear-gradient(to top, rgba(10,13,20,0.86) 0, rgba(10,13,20,0.42) 44%, rgba(10,13,20,0) 84%)",
                }}
              />
              {topBar && <div className="absolute inset-x-0 top-0 z-10">{topBar}</div>}
              <div
                className={`@container absolute bottom-8 left-10 text-white ${
                  hasChat ? "right-[476px]" : "right-10"
                }`}
              >
                <button
                  ref={closeRef}
                  type="button"
                  onClick={onClose}
                  className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-2 px-1 t-subhead font-semibold cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
                  Back
                </button>
                <h2
                  id={titleId}
                  className="t-place whitespace-nowrap pb-[0.08em]"
                  style={{
                    fontSize: `min(6.75rem, 15dvh, ${(175 / Math.max(5, card.destinationCity.length)).toFixed(1)}cqw)`,
                  }}
                >
                  {card.destinationCity}
                </h2>
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 t-body">
                  <span className="flex items-center gap-2">
                    <CalendarDays className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
                    {formatTripDates(card.resolvedStartDate, card.resolvedEndDate)}
                  </span>
                  <span className="flex items-center gap-2">
                    <Users className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
                    {describePeople(card.travelers)}
                  </span>
                  {(canSave || isKept) && (
                    <button
                      type="button"
                      disabled={isKept}
                      onClick={save}
                      aria-label={heartLabel}
                      className={PILL_ON_PHOTO}
                    >
                      {heart}
                      {isKept ? "Saved" : "Save"}
                    </button>
                  )}
                  {!hideFlight && (
                    <button type="button" onClick={() => setIsReplaying(true)} className={PILL_ON_PHOTO}>
                      <Play className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
                      Play reveal
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div
              className="absolute inset-x-4 flex items-center gap-2.5"
              style={{ top: "calc(env(safe-area-inset-top) + 14px)" }}
            >
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Back"
                className={`${ROUND_ON_PHOTO} mr-auto`}
              >
                <ArrowLeft className="h-5.5 w-5.5" strokeWidth={2} aria-hidden="true" />
              </button>
              {!hideFlight && (
                <button
                  type="button"
                  onClick={() => setIsReplaying(true)}
                  aria-label="Play reveal"
                  className={ROUND_ON_PHOTO}
                >
                  <Play className="h-5 w-5 fill-current" strokeWidth={2} aria-hidden="true" />
                </button>
              )}
              {(canSave || isKept) && (
                <button
                  type="button"
                  disabled={isKept}
                  onClick={save}
                  aria-label={heartLabel}
                  className={ROUND_ON_PHOTO}
                >
                  {heart}
                </button>
              )}
            </div>
          )}
        </div>

        {isWide ? (
          <div className={`px-10 pb-10 pt-8 ${hasChat ? "pr-[476px]" : ""}`}>
            <div className="mx-auto grid max-w-[1240px] grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-start gap-12">
              <div className="space-y-7">
                {flightAndHotel}
                {booking}
              </div>
              {days}
            </div>
            <div className="mx-auto mt-9 max-w-[1240px]">{smallPrint}</div>
          </div>
        ) : (
          <div
            className="relative -mt-7 space-y-8 rounded-t-[30px] px-5 pb-8 pt-6"
            style={{ background: "var(--bg)" }}
          >
            <div className="mx-auto max-w-[640px] space-y-8">
              <header>
                <div className="flex items-end justify-between gap-3">
                  <h2
                    id={titleId}
                    className="t-place min-w-0 pb-1"
                    style={{
                      fontSize: card.destinationCity.length > 11 ? "1.875rem" : "2.375rem",
                    }}
                  >
                    {card.destinationCity}
                  </h2>
                  <p className="shrink-0 t-title-1 tabular-nums">
                    {hideFlight ? showPrice(selectedStay.price) : price.label}
                  </p>
                </div>
                <p className="mt-1.5 t-subhead t-secondary">
                  {formatTripDates(card.resolvedStartDate, card.resolvedEndDate)},{" "}
                  {hideFlight ? "the stay" : "price"} for {describePeople(card.travelers)}
                </p>
                <p className="mt-2 t-subhead">{card.tagline}</p>
              </header>
              {flightAndHotel}
              {booking}
              {days}
              {smallPrint}
            </div>
          </div>
        )}
      </div>

      {(footer || !isWide) && (
        <footer
          className="shrink-0 px-5 pt-3"
          style={{
            background: "var(--bg-cell)",
            borderTop: "1px solid var(--separator)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)",
          }}
        >
          <div className="mx-auto max-w-[640px]">
            {footer ? (
              <div className="flex items-center gap-3">{footer(card)}</div>
            ) : (
              <div className="space-y-2.5">
                {hasChat && (
                  <button
                    type="button"
                    onClick={() => openChat(true)}
                    className="flex h-[52px] w-full items-center gap-3 rounded-full pl-5 pr-[5px] text-left cursor-pointer"
                    style={{ background: "var(--fill-2)", color: "var(--label-2)" }}
                  >
                    <MessageCircle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                    <span className="flex-1 t-body">Change this trip</span>
                    <span
                      aria-hidden="true"
                      className="flex h-[42px] w-[42px] items-center justify-center rounded-full text-white"
                      style={{ background: "var(--accent-fill)" }}
                    >
                      <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={showBooking}
                  className="apple-btn apple-btn--prominent min-h-[52px] w-full"
                >
                  Check prices and book
                </button>
              </div>
            )}
          </div>
        </footer>
      )}

      {hasChat && (
        <div
          className={
            isWide
              ? "glass-panel absolute bottom-7 right-10 top-[100px] z-10 w-[396px] overflow-hidden rounded-[28px] shadow-2xl"
              : `absolute inset-0 z-20 ${isChatOpen ? "" : "pointer-events-none"}`
          }
          style={
            isWide
              ? undefined
              : {
                  paddingTop: "env(safe-area-inset-top)",
                  paddingBottom: "env(safe-area-inset-bottom)",
                  background: isChatOpen ? "var(--bg-cell)" : undefined,
                }
          }
        >
          <TripChat
            key={card.id}
            card={card}
            conversation={conversation}
            onConversation={onConversation}
            apiKeys={apiKeys}
            provider={provider}
            hasAiKey={hasAiKey}
            isHidden={!isWide && !isChatOpen}
            onClose={isWide ? undefined : () => openChat(false)}
            onChangeTrip={onUpdate}
            onFindStop={onFindStop && !hideFlight ? () => onFindStop(card) : undefined}
            onOpenKeys={onOpenKeys}
          />
        </div>
      )}
      {isRevealing && <TripReveal key={card.id} card={card} onClose={endReveal} />}
    </div>
  );
}

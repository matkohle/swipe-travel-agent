"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plane,
  Play,
  RefreshCw,
  Route,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { Age, NOT_STORED_NOTE, SearchStart, SearchStatus } from "@/components/SearchStatus";
import { StepperRow } from "@/components/StepperRow";
import { BesideMap, LayoverMap, photoOf, type MapStop } from "@/components/LayoverMap";
import { Reveal, type RevealSlide } from "@/components/TripReveal";
import { useIsWide } from "@/lib/browser/useIsWide";
import { useScreenAwake } from "@/lib/browser/useScreenAwake";
import { buildGoogleFlightsTfsUrl } from "@/lib/booking/googleFlightsTfs";
import { photoAtWidth } from "@/lib/constants/images";
import { AIRPORTS } from "@/lib/constants/airports";
import {
  LayoverRequestSchema,
  MAX_STOP_DAYS,
  MAX_WINDOW_DAYS,
  type LayoverChoice,
  type LayoverOption,
  type LayoverRequest,
  type LayoverResponse,
  type LayoverTicket,
} from "@/lib/layover/types";
import { addDays, shortlistStopovers } from "@/lib/layover/hubs";
import { mergeLayovers } from "@/lib/layover/mergeLayovers";
import { LayoverSearchError, searchLayovers } from "@/lib/layover/searchLayovers";
import { buildStaySearchLinks } from "@/lib/booking/links";
import { loadLayover, type SavedLayover } from "@/lib/preferences/savedSearches";
import { isoDateFromToday } from "@/lib/preferences/tripDates";
import { roomsFor } from "@/lib/pricing/stay";
import { formatMoney, type Place, type TripBrief } from "@/types/travel";

const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "1px solid var(--separator)",
};
const FIELD_STYLE = { background: "var(--fill-2)", color: "var(--label)" };
const DEFAULT_LEAD_DAYS = 45;
const STOPS_TO_REVEAL = 5;
const STOPS_ON_MAP = 8;
const DEFAULT_WINDOW_DAYS = 10;

const placeOf = (iata?: string): Place | undefined => {
  const airport = AIRPORTS.find((option) => option.iata === iata);
  return airport && { iata: airport.iata, city: airport.city, country: airport.country };
};

/** "Sun, Mar 14, 20:50" from a local time without a zone. */
const showTime = (local: string) =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(Date.parse(`${local}Z`));

const showStop = (hours: number) => {
  if (hours < 36) return `${Math.round(hours)} hours`;
  const days = Math.round((hours / 24) * 2) / 2;
  return `${days} days`;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="pb-2 t-title-3"
      >
        {title}
      </h2>
      <div className="overflow-hidden rounded-[22px]" style={CELL_STYLE}>
        {children}
      </div>
    </section>
  );
}

/** Cities Drift would look at, known from the map alone and so without a price. */
const stopsOnTheWay = (origin?: Place, destination?: Place, wish?: Place): MapStop[] => {
  if (!origin || !destination) return [];
  const places = shortlistStopovers(origin.iata, destination.iata, STOPS_ON_MAP).map(
    ({ place }) => place
  );
  const isNew =
    wish &&
    ![origin, destination, ...places].some(({ iata }) => iata === wish.iata);
  return [...(isNew ? [wish] : []), ...places].map((place) => ({ place }));
};

/** From where to where somebody flies anyway, e.g. for a trip they looked at. */
export interface LayoverRoute {
  originIata: string;
  destinationIata: string;
  travelers: number;
}

function LayoverForm({
  brief,
  route,
  last,
  revealSwitch,
  before,
  onSubmit,
}: {
  brief: TripBrief;
  revealSwitch: React.ReactNode;
  /** Above the form, e.g. the way back to the results. */
  before: React.ReactNode;
  route: LayoverRoute | null;
  last: LayoverRequest | null;
  onSubmit: (request: LayoverRequest) => void;
}) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [origin, setOrigin] = useState(
    () => placeOf(route?.originIata) ?? last?.origin ?? placeOf(brief.originIata)
  );
  const [destination, setDestination] = useState(
    () =>
      placeOf(route?.destinationIata) ??
      last?.destination ??
      (brief.destinationIata === brief.originIata ? undefined : placeOf(brief.destinationIata))
  );
  const [wishedStop, setWishedStop] = useState<Place | undefined>(
    route ? undefined : last?.wishedStop
  );
  // Days that have passed cannot be searched any more.
  const lastDays = last && last.earliest >= today ? last : null;
  const [earliest, setEarliest] = useState(
    () => lastDays?.earliest ?? addDays(today, DEFAULT_LEAD_DAYS)
  );
  const [latest, setLatest] = useState(
    () => lastDays?.latest ?? addDays(today, DEFAULT_LEAD_DAYS + DEFAULT_WINDOW_DAYS)
  );
  const [maxStopDays, setMaxStopDays] = useState(last?.maxStopDays ?? 3);
  const [travelers, setTravelers] = useState(
    Math.min(9, route?.travelers ?? last?.travelers ?? brief.travelers)
  );
  const [error, setError] = useState<string | null>(null);
  const isWide = useIsWide();
  const onTheWay = useMemo(() => stopsOnTheWay(origin, destination, wishedStop), [
    origin,
    destination,
    wishedStop,
  ]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!origin || !destination) {
      setError("Choose where you start and where you have to go.");
      return;
    }
    if (earliest < today) {
      setError("Choose days in the future.");
      return;
    }
    const isUseful =
      wishedStop && wishedStop.iata !== origin.iata && wishedStop.iata !== destination.iata;
    const parsed = LayoverRequestSchema.safeParse({
      origin,
      destination,
      earliest,
      latest,
      maxStopDays,
      travelers,
      currency: brief.currency,
      ...(isUseful ? { wishedStop } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }
    onSubmit(parsed.data);
  };

  return (
    <BesideMap
      map={
        isWide || (origin && destination) ? (
          <LayoverMap origin={origin} destination={destination} stops={onTheWay} />
        ) : null
      }
    >
    {before}
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <header>
        <div className="flex items-center justify-between gap-3">
          <h1 className="t-large-title">Layover</h1>
          {revealSwitch}
        </div>
        <p className="t-subhead t-secondary mt-1">
          You have to fly from A to B anyway? Drift finds a city on the way where you can stay
          for a few days, and what that costs compared with simply flying.
        </p>
      </header>

      <Section title="From">
        <div className="p-3.5">
          <AirportPicker
            label="Departure city or airport code"
            value={origin}
            onChange={(airport) => setOrigin(placeOf(airport.iata))}
          />
        </div>
      </Section>
      <Section title="To">
        <div className="p-3.5">
          <AirportPicker
            label="Destination city or airport code"
            value={destination}
            onChange={(airport) => setDestination(placeOf(airport.iata))}
            quickPicks={["MUC", "FRA", "SIN", "JFK"]}
          />
        </div>
      </Section>

      <Section title="When are you flexible?">
        {[
          { label: "Leave on this day or later", value: earliest, set: setEarliest, min: today },
          { label: "Arrive on this day at the latest", value: latest, set: setLatest, min: earliest },
        ].map(({ label, value, set, min }, index) => (
          <label
            key={label}
            className="flex items-center justify-between gap-3 px-3.5 py-3"
            style={index > 0 ? { borderTop: "1px solid var(--separator)" } : undefined}
          >
            <span className="t-subhead font-medium">{label}</span>
            <input
              type="date"
              value={value}
              min={min}
              onChange={(event) => set(event.target.value)}
              className="min-h-[44px] rounded-[12px] px-3 t-subhead outline-none"
              style={FIELD_STYLE}
            />
          </label>
        ))}
        <p className="px-3.5 pb-3 t-caption-1 t-secondary">
          Up to {MAX_WINDOW_DAYS} days. The wider the window, the better the chance of a cheap stop.
        </p>
      </Section>

      <Section title="The stop">
        <StepperRow
          title="Longest stop"
          hint="From one night up to this many days"
          value={maxStopDays}
          min={1}
          max={MAX_STOP_DAYS}
          hasDivider={false}
          onChange={setMaxStopDays}
        />
        <StepperRow
          title="Travelers"
          hint="1 to 9"
          value={travelers}
          min={1}
          max={9}
          onChange={setTravelers}
        />
        <div className="p-3.5" style={{ borderTop: "1px solid var(--separator)" }}>
          <p className="mb-2 t-subhead font-medium">
            A city you would like to see <span className="t-secondary">· optional</span>
          </p>
          <AirportPicker
            label="City you would like to stop in"
            value={wishedStop}
            onChange={(airport) => setWishedStop(placeOf(airport.iata))}
            quickPicks={["PVG", "IST", "DXB", "SIN"]}
          />
          {wishedStop && (
            <button
              type="button"
              onClick={() => setWishedStop(undefined)}
              className="mt-1 min-h-[44px] t-footnote font-semibold cursor-pointer"
              style={{ color: "var(--accent-text)" }}
            >
              No special wish
            </button>
          )}
        </div>
      </Section>

      {error && (
        <p role="alert" className="px-1 t-footnote font-medium" style={{ color: "var(--red-text)" }}>
          {error}
        </p>
      )}
      <button
        type="submit"
        className="apple-btn apple-btn--prominent min-h-[52px] w-full"
      >
        <Route className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
        Find a stop on the way
      </button>
      <p className="t-caption-1 t-secondary text-center">
        Real fares from Kiwi.com. No key needed. This takes about a minute.
      </p>
    </form>
    </BesideMap>
  );
}

function Ticket({ ticket, label, currency }: { ticket: LayoverTicket; label: string; currency: LayoverRequest["currency"] }) {
  return (
    <div className="space-y-2 rounded-[16px] p-3.5" style={CELL_STYLE}>
      {ticket.flights.map((flight) => (
        <div key={flight.departure} className="flex items-start gap-2.5">
          <Plane
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "var(--accent-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="t-subhead font-semibold">
              {label} · {flight.from} → {flight.to}
            </p>
            <p className="t-caption-1 t-secondary">
              {showTime(flight.departure)} → {showTime(flight.arrival)}
            </p>
            <p className="t-caption-1 t-secondary">
              {flight.airline} ·{" "}
              {flight.stops === 0 ? "Nonstop" : `changes in ${flight.via.join(", ")}`}
            </p>
          </div>
          <p className="t-subhead font-bold tabular-nums">{formatMoney(ticket.price, currency)}</p>
        </div>
      ))}
      <a
        href={ticket.bookingUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="apple-btn apple-btn--tinted w-full no-underline text-[0.9375rem]"
      >
        See it on Kiwi.com
        <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
      </a>
    </div>
  );
}

const showExtra = (extraCost: number, currency: LayoverRequest["currency"]) =>
  extraCost < 0
    ? `${formatMoney(-extraCost, currency)} cheaper`
    : extraCost === 0
      ? "Same price"
      : `+${formatMoney(extraCost, currency)}`;

/** Google Flights with both legs filled in, for cities Kiwi.com gave no price for. */
const searchLinkFor = (stop: Place, { origin, destination, earliest, latest, ...party }: LayoverRequest) => {
  const middle = addDays(earliest, Math.max(1, Math.min(party.maxStopDays, 3)));
  return buildGoogleFlightsTfsUrl({
    tripType: "multi-city",
    legs: [
      { originIata: origin.iata, destinationIata: stop.iata, date: earliest },
      {
        originIata: stop.iata,
        destinationIata: destination.iata,
        date: middle < latest ? middle : latest,
      },
    ],
    travelers: party.travelers,
    currency: party.currency,
  });
};

const showWait = (hours: number) => {
  const whole = Math.max(1, Math.round(hours));
  return whole === 1 ? "an hour" : `${whole} hours`;
};

/** One city: a row with its price, which opens to show the tickets. */
function StopRow({
  option,
  request,
  isActive,
  isOpen,
  onToggle,
}: {
  option: LayoverOption;
  request: LayoverRequest;
  /** The route on the map goes through this city. */
  isActive: boolean;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { currency } = request;
  const detailsId = useId();
  const [chosen, setChosen] = useState(0);
  const choice: LayoverChoice = option.choices[Math.min(chosen, option.choices.length - 1)];
  const choicesByLength = [...option.choices].sort((a, b) => a.hours - b.hours);
  const photo = photoOf(option.stop);
  const flights = choice.tickets.flatMap((ticket) => ticket.flights);
  const [first, second] = choice.tickets;
  const checkIn = flights[0].arrival.slice(0, 10);
  const checkOut = second ? second.flights[0].departure.slice(0, 10) : null;
  const hotelLinks =
    checkOut && checkOut > checkIn
      ? buildStaySearchLinks({
          city: option.stop.city,
          country: option.stop.country,
          checkIn,
          checkOut,
          travelers: request.travelers,
          rooms: roomsFor(request.travelers),
          currency,
        })
      : [];
  return (
    <li
      id={cardId(option.stop.iata)}
      className="scroll-mt-[96px] rounded-[22px]"
      style={isActive ? { background: "var(--chosen)" } : undefined}
    >
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={detailsId}
          onClick={onToggle}
          className="flex w-full items-center gap-3.5 p-3 text-left cursor-pointer"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- delivered by Wikimedia in the right size
            <img
              src={photoAtWidth(photo.url, 500)}
              alt=""
              className="h-[72px] w-[72px] shrink-0 rounded-[16px] object-cover"
              style={{ objectPosition: `50% ${photo.focus ?? 50}%`, background: "var(--fill)" }}
            />
          ) : (
            <span
              className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[16px]"
              style={{ background: "var(--fill)" }}
            >
              <Plane className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block t-title-3 truncate">{option.stop.city}</span>
            <span className="block t-footnote t-secondary">
              {showStop(choice.hours)}, {second ? "two separate tickets" : "one ticket"}
            </span>
            {isWished(option, request) && (
              <span
                className="block t-footnote font-semibold"
                style={{ color: "var(--accent-text)" }}
              >
                Your wish
              </span>
            )}
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span
              className="block t-title-3"
              style={{ color: choice.extraCost < 0 ? "var(--green-text)" : "var(--label)" }}
            >
              {showExtra(choice.extraCost, currency)}
            </span>
            <span className="block t-footnote t-secondary">
              {formatMoney(choice.price, currency)} in total
            </span>
          </span>
          <ChevronDown
            className={`h-5 w-5 shrink-0 t-secondary transition-transform motion-reduce:transition-none ${
              isOpen ? "rotate-180" : ""
            }`}
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div id={detailsId} hidden={!isOpen} className="space-y-3 px-3 pb-4 pt-1">
      {option.choices.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="How long to stay">
          {choicesByLength.map((other) => (
            <button
              key={`${other.hours}-${other.price}`}
              type="button"
              aria-pressed={other === choice}
              onClick={() => setChosen(option.choices.indexOf(other))}
              className="min-h-[44px] rounded-full px-3.5 t-footnote font-semibold tabular-nums cursor-pointer"
              style={
                other === choice
                  ? { background: "var(--accent-fill)", color: "#ffffff" }
                  : { background: "var(--bg-cell)", color: "var(--label)" }
              }
            >
              {showStop(other.hours)} · {showExtra(other.extraCost, currency)}
            </button>
          ))}
        </div>
      )}

      {option.usualWaitHours !== undefined && (
        <p className="t-footnote">
          Cheap flights on this route change planes here anyway and wait about{" "}
          {showWait(option.usualWaitHours)}. On these days you get{" "}
          {showStop(choice.hours)} in the city instead.
        </p>
      )}

      <div className="space-y-2">
        <Ticket ticket={first} label={second ? "Ticket 1" : "One ticket"} currency={currency} />
        {second && <Ticket ticket={second} label="Ticket 2" currency={currency} />}
      </div>

      {second && (
        <p className="flex items-start gap-2 t-caption-1 t-secondary">
          <TriangleAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--orange-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <span>
            Two separate tickets: you collect your bags in {option.stop.city}, and if the first
            flight is cancelled, the second one is not changed for you.
            {flights[0].to !== flights[1].from &&
              ` You land at ${flights[0].to} and leave from ${flights[1].from}, another airport.`}{" "}
            Check whether you need a visa.
          </span>
        </p>
      )}

      {hotelLinks.length > 0 && (
        <div className="flex flex-wrap gap-x-4 t-footnote font-semibold">
          {hotelLinks.map((link) => (
            <a
              key={link.provider}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 no-underline"
              style={{ color: "var(--accent-text)" }}
            >
              Stay there: {link.provider}
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </a>
          ))}
        </div>
      )}
      {option.checkedAt && (
        <p className="t-caption-1 t-secondary">
          Price from <Age iso={option.checkedAt} />
        </p>
      )}
      </div>
    </li>
  );
}

const cardId = (iata: string) => `stop-${iata}`;

/** One slide for the question, two for each stop. */
function slidesOfLayover({ request, options, baseline }: LayoverResponse): RevealSlide[] {
  const { currency, origin, destination } = request;
  return [
    {
      eyebrow: "You have to fly anyway",
      title: `${origin.city} → ${destination.city}`,
      detail: `${formatMoney(baseline.price, currency)} without a stop. But what if you stopped in…`,
      photoUrl: photoOf(destination)?.url,
    },
    ...options.slice(0, STOPS_TO_REVEAL).flatMap(({ stop, choices: [best] }) => [
      {
        eyebrow: "How about",
        title: stop.city,
        detail: `${showStop(best.hours)} in ${stop.country}`,
        photoUrl: photoOf(stop)?.url,
      },
      {
        eyebrow: stop.city,
        title: showExtra(best.extraCost, currency),
        detail: `${showTime(best.tickets[0].flights[0].departure)}, ${formatMoney(best.price, currency)} for the flights`,
        photoUrl: photoOf(stop)?.url,
      },
    ]),
  ];
}

const isWished = (option: LayoverOption, request: LayoverRequest) =>
  option.stop.iata === request.wishedStop?.iata;

/** The city somebody asked for comes first, then the cheapest. */
const inOrder = (result: LayoverResponse): LayoverResponse => ({
  ...result,
  options: [...result.options].sort(
    (a, b) => Number(isWished(b, result.request)) - Number(isWished(a, result.request))
  ),
});

type Phase = "searching" | "done" | "interrupted";

function Results({
  header,
  result,
  phase,
  onTryAgain,
}: {
  header: React.ReactNode;
  result: LayoverResponse;
  phase: Phase;
  onTryAgain: () => void;
}) {
  const isDone = phase === "done";
  const { baseline, options, request, unpriced } = result;
  const { currency } = request;
  const [flight] = baseline.flights;
  const [picked, setPicked] = useState<{ iata: string; isOpen: boolean } | null>(null);
  const active =
    options.find(({ stop }) => stop.iata === picked?.iata)?.stop.iata ?? options[0]?.stop.iata;
  const mapStops = useMemo(
    () => [
      ...options.map(({ stop, choices: [best] }) => ({
        place: stop,
        note: showExtra(best.extraCost, currency),
      })),
      ...(isDone
        ? unpriced
        : stopsOnTheWay(request.origin, request.destination, request.wishedStop).map(
            ({ place }) => place
          )
      )
        .filter(({ city }) => !options.some(({ stop }) => stop.city === city))
        .map((place) => ({ place })),
    ],
    [options, unpriced, isDone, request, currency]
  );

  const showStopOf = (iata: string) => {
    if (!options.some(({ stop }) => stop.iata === iata)) return;
    setPicked({ iata, isOpen: true });
    document.getElementById(cardId(iata))?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <BesideMap
      map={
        <LayoverMap
          origin={request.origin}
          destination={request.destination}
          stops={mapStops}
          activeIata={active}
          onSelect={showStopOf}
        />
      }
    >
      {header}

      {options.length > 0 && (
        <ul className="-mx-1 space-y-1" aria-label="Cities on the way">
          {options.map((option) => {
            const { iata } = option.stop;
            const isOpen = picked?.iata === iata && picked.isOpen;
            return (
              <StopRow
                key={iata}
                option={option}
                request={request}
                isActive={iata === active}
                isOpen={isOpen}
                onToggle={() => setPicked({ iata, isOpen: !isOpen })}
              />
            );
          })}
        </ul>
      )}

      {phase === "searching" && (
        <p role="status" className="flex items-center gap-2.5 px-2 t-subhead">
          <Loader2
            className="h-4.5 w-4.5 shrink-0 animate-spin motion-reduce:animate-none t-accent"
            aria-hidden="true"
          />
          {options.length === 0
            ? "Looking for stops on the way…"
            : `${options.length} ${options.length === 1 ? "city" : "cities"} so far, still looking for more…`}
        </p>
      )}
      {isDone && options.length === 0 && (
        <p className="px-2 t-subhead">
          Drift got no price for a stop on these days. Check again, or try a wider window or a
          longer stop.
        </p>
      )}

      <section className="px-2 pt-4" style={{ borderTop: "1px solid var(--separator)" }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="t-headline">Without a stop</h3>
            <p className="t-footnote t-secondary">
              {flight.airline}, {showTime(flight.departure)}
              {flight.via.length > 0 ? `, changes in ${flight.via.join(", ")}` : ", nonstop"}
            </p>
          </div>
          <p className="t-title-3 tabular-nums">{formatMoney(baseline.price, currency)}</p>
        </div>
        <a
          href={baseline.bookingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1 t-footnote font-semibold no-underline"
          style={{ color: "var(--accent-text)" }}
        >
          See it on Kiwi.com
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </a>
      </section>

      {isDone && unpriced.length > 0 && (
        <section className="px-2 pt-4" style={{ borderTop: "1px solid var(--separator)" }}>
          <h3 className="t-headline">Also on the way, without a price right now</h3>
          <ul className="mt-1">
            {unpriced.map((stop) => {
              const url = searchLinkFor(stop, request);
              return (
                <li key={stop.iata} className="flex min-h-[44px] items-center justify-between gap-3">
                  <span className="t-subhead">
                    {stop.city} <span className="t-secondary">{stop.country}</span>
                  </span>
                  {url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 t-footnote font-semibold no-underline"
                      style={{ color: "var(--accent-text)" }}
                    >
                      Google Flights
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={onTryAgain}
            className="apple-btn apple-btn--outline mt-2 text-[0.9375rem]"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Check these again
          </button>
        </section>
      )}
      <p className="px-2 t-caption-1 t-secondary">
        Prices are for {request.travelers === 1 ? "1 person" : `all ${request.travelers} people`}{" "}
        and were looked up on Kiwi.com <Age iso={result.checkedAt} />. The stay in the city is not
        included.
      </p>
    </BesideMap>
  );
}

type State =
  | { status: "form" }
  | { status: "loading" }
  | { status: "ready"; result: LayoverResponse; phase: Phase; isRevealed: boolean; error?: string }
  | { status: "interrupted" }
  | { status: "failed"; message: string };

/** How a search stands when somebody comes back to it. Nothing runs until they ask for it. */
function stateOf(saved: SavedLayover | null): State {
  if (saved?.result) {
    return {
      status: "ready",
      result: inOrder(saved.result),
      phase: saved.isDone ? "done" : "interrupted",
      isRevealed: true,
    };
  }
  const canContinue = saved && !saved.isDone && saved.request.earliest >= isoDateFromToday();
  return { status: canContinue ? "interrupted" : "form" };
}

const describeRequest = ({ earliest, latest, maxStopDays, travelers }: LayoverRequest) => {
  const day = (date: string) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
      Date.parse(date)
    );
  return [
    `${day(earliest)} to ${day(latest)}`,
    `stop of up to ${maxStopDays} ${maxStopDays === 1 ? "day" : "days"}`,
    travelers === 1 ? "1 person" : `${travelers} people`,
  ].join(" · ");
};

/** Stays mounted while other parts of Drift are open, so that a search goes on. */
export function LayoverView({
  brief,
  route = null,
  accountEmail,
  isShown,
  isOffline,
  isRevealOn,
  revealSwitch,
  onRemember,
  onSave,
}: {
  brief: TripBrief;
  /** Fills in the form instead of showing the last search. */
  route?: LayoverRoute | null;
  accountEmail: string;
  isShown: boolean;
  isOffline: boolean;
  /** Shows the stops as a reveal before the list. */
  isRevealOn: boolean;
  revealSwitch: React.ReactNode;
  onRemember: (request: LayoverRequest) => void;
  /** Returns false if this browser could not store it. */
  onSave: (layover: SavedLayover) => boolean;
}) {
  const [saved, setSaved] = useState(() => loadLayover(accountEmail));
  const [state, setState] = useState<State>(() =>
    route ? { status: "form" } : stateOf(saved)
  );
  const [isStored, setIsStored] = useState(true);
  const [isReplaying, setIsReplaying] = useState(false);
  const last = saved?.request ?? null;
  const lastStops = useMemo(
    () => stopsOnTheWay(last?.origin, last?.destination, last?.wishedStop),
    [last]
  );
  const abortRef = useRef<AbortController | null>(null);
  useScreenAwake(
    state.status === "loading" || (state.status === "ready" && state.phase === "searching")
  );

  useEffect(() => () => abortRef.current?.abort(), []);
  const isShownRef = useRef(isShown);
  useEffect(() => {
    isShownRef.current = isShown;
  }, [isShown]);
  useEffect(() => {
    if (isShownRef.current) window.scrollTo(0, 0);
  }, [state.status]);

  const keep = (layover: SavedLayover) => {
    setSaved(layover);
    setIsStored(onSave(layover));
  };

  /** What an earlier search for the same request found stays until there is something newer. */
  const search = async (request: LayoverRequest) => {
    const isSame = JSON.stringify(saved?.request) === JSON.stringify(request);
    const earlier = isSame ? (saved?.result ?? null) : null;
    const isRevealed = earlier !== null;
    let found = earlier;
    onRemember(request);
    keep({ request, result: earlier, isDone: false });
    setState(
      earlier
        ? { status: "ready", result: inOrder(earlier), phase: "searching", isRevealed }
        : { status: "loading" }
    );
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      await searchLayovers(request, abort.signal, (news, isDone) => {
        const result = mergeLayovers(earlier, news, isDone);
        found = result;
        keep({ request, result, isDone });
        setState({
          status: "ready",
          result: inOrder(result),
          phase: isDone ? "done" : "searching",
          isRevealed,
        });
      });
    } catch (error) {
      if (abort.signal.aborted) return;
      const message =
        error instanceof LayoverSearchError
          ? error.message
          : "That did not work. Please try again.";
      setState(
        found
          ? {
              status: "ready",
              result: inOrder(found),
              phase: "interrupted",
              isRevealed: true,
              error: message,
            }
          : { status: "failed", message }
      );
    }
  };

  const searchAgain = () => {
    if (!last) return;
    // Without other services, or for days that have passed, the form says what is missing.
    if (isOffline || last.earliest < isoDateFromToday()) setState({ status: "form" });
    else void search(last);
  };

  const backToForm = () => {
    abortRef.current?.abort();
    setState({ status: "form" });
  };

  if (state.status === "form") {
    if (isOffline) {
      return (
        <p className="apple-card mx-auto max-w-[640px] p-4 t-footnote">
          You switched other services off. Layovers need real fares, so switch them on again under
          Profile → Settings.
        </p>
      );
    }
    return (
      <LayoverForm
        brief={brief}
        route={route}
        last={last}
        revealSwitch={revealSwitch}
        before={
          saved?.result && (
            <button
              type="button"
              onClick={() => setState(stateOf(saved))}
              className="apple-btn apple-btn--outline text-[0.9375rem]"
            >
              <ArrowRight className="h-4 w-4 rotate-180" strokeWidth={2} aria-hidden="true" />
              Back to your results
            </button>
          )
        }
        onSubmit={(request) => void search(request)}
      />
    );
  }

  const header = (
    <header>
      <h1 className="t-title-1">Stop on the way to {last?.destination.city}</h1>
      {last && (
        <p className="mt-1 t-footnote t-secondary">
          From {last.origin.city} · {describeRequest(last)}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={backToForm}
          className="apple-btn apple-btn--outline text-[0.9375rem]"
          style={{ padding: "0 16px" }}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {state.status === "loading" ? "Cancel" : "Edit"}
        </button>
        {state.status === "ready" && state.phase === "done" && state.result.options.length > 0 && (
          <button
            type="button"
            onClick={() => setIsReplaying(true)}
            className="apple-btn apple-btn--outline text-[0.9375rem]"
            style={{ padding: "0 16px" }}
          >
            <Play className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
            Play
          </button>
        )}
        {revealSwitch}
      </div>
    </header>
  );

  return (
    <>
      {state.status === "ready" ? (
        <Results
          header={
            <>
              {header}
              {state.phase !== "searching" && (
                <SearchStatus
                  searchedAt={state.result.checkedAt}
                  notes={[
                    state.error ??
                      (state.phase === "interrupted" &&
                        "This search was interrupted. What it found is still here."),
                    !isStored && NOT_STORED_NOTE,
                  ]}
                  actionLabel={state.phase === "interrupted" ? "Continue" : "Search again"}
                  onSearch={searchAgain}
                />
              )}
            </>
          }
          result={state.result}
          phase={state.phase}
          onTryAgain={searchAgain}
        />
      ) : (
        <BesideMap
          map={
            <LayoverMap origin={last?.origin} destination={last?.destination} stops={lastStops} />
          }
        >
          {header}
          {state.status === "loading" && (
            <div role="status" className="flex items-start gap-3.5 pt-1">
              <Loader2
                className="mt-0.5 h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none t-accent"
                aria-hidden="true"
              />
              <div>
                <p className="t-headline">Looking at every day in your window…</p>
                <p className="mt-1 t-footnote t-secondary">
                  Drift checks up to twelve cities on the way and shows each as soon as it has a
                  price. Kiwi.com often needs several tries, so this can take a minute or more. If
                  you open another app, the search goes on when you come back.
                </p>
              </div>
            </div>
          )}
          {state.status === "interrupted" && last && (
            <SearchStart
              isInterrupted
              inputs={describeRequest(last)}
              onSearch={searchAgain}
              onEdit={backToForm}
            />
          )}
          {state.status === "failed" && (
            <div className="space-y-3">
              <p role="alert" className="t-subhead">
                {state.message}
              </p>
              <button
                type="button"
                onClick={searchAgain}
                className="apple-btn apple-btn--prominent"
              >
                Try again
              </button>
            </div>
          )}
        </BesideMap>
      )}
      {isShown &&
        state.status === "ready" &&
        state.phase === "done" &&
        state.result.options.length > 0 &&
        (isReplaying || (isRevealOn && !state.isRevealed)) && (
          <Reveal
            label="Your possible stops in a few pictures"
            slides={slidesOfLayover(state.result)}
            lastButton="See all stops"
            onClose={() => {
              setIsReplaying(false);
              setState({ ...state, isRevealed: true });
            }}
          />
        )}
    </>
  );
}

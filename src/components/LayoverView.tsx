"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Clock,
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
import { RouteMap, type MapStop } from "@/components/RouteMap";
import { Reveal, type RevealSlide } from "@/components/TripReveal";
import { useIsWide } from "@/lib/browser/useIsWide";
import { useScreenAwake } from "@/lib/browser/useScreenAwake";
import { destinationByIata, destinationByName } from "@/data/destinations";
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
  border: "0.5px solid var(--separator)",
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
        className="px-4 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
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

function LayoverForm({
  brief,
  last,
  onSubmit,
}: {
  brief: TripBrief;
  last: LayoverRequest | null;
  onSubmit: (request: LayoverRequest) => void;
}) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [origin, setOrigin] = useState(() => last?.origin ?? placeOf(brief.originIata));
  const [destination, setDestination] = useState(
    () =>
      last?.destination ??
      (brief.destinationIata === brief.originIata ? undefined : placeOf(brief.destinationIata))
  );
  const [wishedStop, setWishedStop] = useState<Place | undefined>(last?.wishedStop);
  // Days that have passed cannot be searched any more.
  const lastDays = last && last.earliest >= today ? last : null;
  const [earliest, setEarliest] = useState(
    () => lastDays?.earliest ?? addDays(today, DEFAULT_LEAD_DAYS)
  );
  const [latest, setLatest] = useState(
    () => lastDays?.latest ?? addDays(today, DEFAULT_LEAD_DAYS + DEFAULT_WINDOW_DAYS)
  );
  const [maxStopDays, setMaxStopDays] = useState(last?.maxStopDays ?? 3);
  const [travelers, setTravelers] = useState(last?.travelers ?? Math.min(9, brief.travelers));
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
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <header className="px-1">
        <h1 className="t-large-title tracking-tight">Layover</h1>
        <p className="t-subhead t-secondary mt-0.5">
          You have to fly from A to B anyway? Drift finds a city on the way where you can stay
          for a few days, and what that costs compared with simply flying.
        </p>
      </header>

      {isWide && <RouteMap origin={origin} destination={destination} stops={onTheWay} />}

      <div className="space-y-5 min-[1080px]:grid min-[1080px]:grid-cols-3 min-[1080px]:items-start min-[1080px]:gap-5 min-[1080px]:space-y-0">
      <div className="space-y-5">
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
      </div>

      <Section title="When are you flexible?">
        {[
          { label: "Leave on this day or later", value: earliest, set: setEarliest, min: today },
          { label: "Arrive on this day at the latest", value: latest, set: setLatest, min: earliest },
        ].map(({ label, value, set, min }, index) => (
          <label
            key={label}
            className="flex items-center justify-between gap-3 px-3.5 py-3"
            style={index > 0 ? { borderTop: "0.5px solid var(--separator)" } : undefined}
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
        <div className="p-3.5" style={{ borderTop: "0.5px solid var(--separator)" }}>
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
      </div>

      {error && (
        <p role="alert" className="px-4 t-footnote font-medium" style={{ color: "var(--red-text)" }}>
          {error}
        </p>
      )}
      <button
        type="submit"
        className="apple-btn apple-btn--prominent w-full min-[1080px]:mx-auto min-[1080px]:max-w-[420px]"
        // A flex button is not centred by its margins alone.
        style={{ display: "flex" }}
      >
        <Route className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
        Find a Stop on the Way
      </button>
      <p className="t-caption-1 t-secondary text-center">
        Real fares from Kiwi.com. No key needed. This takes about a minute.
      </p>
    </form>
  );
}

function Ticket({ ticket, label, currency }: { ticket: LayoverTicket; label: string; currency: LayoverRequest["currency"] }) {
  return (
    <div className="rounded-[14px] p-3 space-y-2" style={{ background: "var(--bg-grouped)" }}>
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

function OptionCard({ option, request }: { option: LayoverOption; request: LayoverRequest }) {
  const { currency } = request;
  const [chosen, setChosen] = useState(0);
  const choice: LayoverChoice = option.choices[Math.min(chosen, option.choices.length - 1)];
  const choicesByLength = [...option.choices].sort((a, b) => a.hours - b.hours);
  const isCheaper = choice.extraCost < 0;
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
    <article
      id={cardId(option.stop.iata)}
      className="apple-card scroll-mt-[88px] overflow-hidden"
      aria-label={`Stop in ${option.stop.city}`}
    >
      <StopPhoto stop={option.stop} />
      <div className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="t-title-2">{option.stop.city}</h3>
          {option.stop.iata === request.wishedStop?.iata && (
            <p className="t-caption-1 font-semibold" style={{ color: "var(--accent-text)" }}>
              Your wish
            </p>
          )}
          <p className="inline-flex items-center gap-1.5 t-footnote t-secondary">
            <Clock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            {showStop(choice.hours)} in {option.stop.country}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className="t-title-3 font-bold tabular-nums"
            style={{ color: isCheaper ? "var(--green-text)" : "var(--label)" }}
          >
            {showExtra(choice.extraCost, currency)}
          </p>
          <p className="t-caption-1 t-secondary tabular-nums">
            {formatMoney(choice.price, currency)} in total
          </p>
          {option.checkedAt && (
            <p className="t-caption-1 t-secondary">
              Price from <Age iso={option.checkedAt} />
            </p>
          )}
        </div>
      </div>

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
                  : { background: "var(--fill-2)", color: "var(--label)" }
              }
            >
              {showStop(other.hours)} · {showExtra(other.extraCost, currency)}
            </button>
          ))}
        </div>
      )}

      {option.usualWaitHours !== undefined && (
        <p className="rounded-[12px] px-3 py-2 t-footnote" style={{ background: "var(--fill-2)" }}>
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
      </div>
    </article>
  );
}

const cardId = (iata: string) => `stop-${iata}`;

/** Photo of a stop, if Drift has one with a known licence. */
const photoOf = (stop: Place) =>
  (destinationByIata(stop.iata) ?? destinationByName(stop.city))?.photo;

function StopPhoto({ stop }: { stop: Place }) {
  const photo = photoOf(stop);
  if (!photo) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- delivered by Wikimedia in the right size
    <img
      src={photoAtWidth(photo.url, 1280)}
      alt={photo.alt}
      className="aspect-[21/9] w-full object-cover"
      style={{ objectPosition: `50% ${photo.focus ?? 50}%` }}
    />
  );
}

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
  result,
  phase,
  onTryAgain,
}: {
  result: LayoverResponse;
  phase: Phase;
  onTryAgain: () => void;
}) {
  const isDone = phase === "done";
  const { baseline, options, request, unpriced } = result;
  const { currency } = request;
  const [flight] = baseline.flights;
  const isWide = useIsWide();
  const mapStops = useMemo(
    () => [
      ...options.map(({ stop, choices: [best] }) => ({
        place: stop,
        note: showExtra(best.extraCost, currency),
        isCheaper: best.extraCost < 0,
      })),
      ...(isDone ? unpriced : stopsOnTheWay(request.origin, request.destination, request.wishedStop).map(({ place }) => place))
        .filter(({ city }) => !options.some(({ stop }) => stop.city === city))
        .map((place) => ({ place })),
    ],
    [options, unpriced, isDone, request, currency]
  );
  const comparison = (
    <>
      <div className="apple-card p-4">
        <p className="t-caption-1 font-semibold uppercase tracking-wide t-secondary">
          Without a stop
        </p>
        <div className="mt-1 flex items-start justify-between gap-3">
          <p className="t-subhead">
            {flight.airline}, {showTime(flight.departure)}
            {flight.via.length > 0 ? `, changes in ${flight.via.join(", ")}` : ", nonstop"}
          </p>
          <p className="t-title-3 font-bold tabular-nums">{formatMoney(baseline.price, currency)}</p>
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
      </div>

      {phase === "searching" && (
        <p role="status" className="apple-card flex items-center gap-2.5 p-4 t-subhead">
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
        <p className="apple-card p-5 t-subhead">
          Drift got no price for a stop on these days. Check again, or try a wider window or a
          longer stop.
        </p>
      )}
    </>
  );
  const others = (
    <>
      {isDone && unpriced.length > 0 && (
        <div className="apple-card p-4">
          <p className="t-subhead font-semibold">Also on the way, without a price right now</p>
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
                      Search on Google Flights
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
            className="apple-btn apple-btn--tinted mt-2 w-full text-[0.9375rem]"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Check these again
          </button>
        </div>
      )}
      <p className="px-1 t-caption-1 t-secondary">
        Prices are for {request.travelers === 1 ? "1 person" : `all ${request.travelers} people`}{" "}
        and were looked up on Kiwi.com <Age iso={result.checkedAt} />. The stay in the city is not included.
      </p>
    </>
  );

  if (isWide) {
    return (
      <div className="space-y-5">
        <RouteMap
          origin={request.origin}
          destination={request.destination}
          stops={mapStops}
          isSearching={phase === "searching"}
          onSelect={(iata) =>
            document.getElementById(cardId(iata))?.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "auto"
                : "smooth",
              block: "start",
            })
          }
        />
        <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-5">
          <aside aria-label="Compared with flying through" className="sticky top-[88px] space-y-4">
            {comparison}
            {others}
          </aside>
          <div className="grid grid-cols-1 items-start gap-5 min-[1240px]:grid-cols-2">
            {options.map((option) => (
              <OptionCard key={option.stop.iata} option={option} request={request} />
            ))}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {comparison}
      {options.map((option) => (
        <OptionCard key={option.stop.iata} option={option} request={request} />
      ))}
      {others}
    </div>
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
  accountEmail,
  isShown,
  isOffline,
  isRevealOn,
  onRemember,
  onSave,
}: {
  brief: TripBrief;
  accountEmail: string;
  isShown: boolean;
  isOffline: boolean;
  /** Shows the stops as a reveal before the list. */
  isRevealOn: boolean;
  onRemember: (request: LayoverRequest) => void;
  /** Returns false if this browser could not store it. */
  onSave: (layover: SavedLayover) => boolean;
}) {
  const [saved, setSaved] = useState(() => loadLayover(accountEmail));
  const [state, setState] = useState<State>(() => stateOf(saved));
  const [isStored, setIsStored] = useState(true);
  const [isReplaying, setIsReplaying] = useState(false);
  const last = saved?.request ?? null;
  const isWide = useIsWide();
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
    return (
      <div className="mx-auto w-full max-w-[640px] space-y-4 min-[1080px]:max-w-none">
        {saved?.result && (
          <button
            type="button"
            onClick={() => setState(stateOf(saved))}
            className="apple-btn apple-btn--tinted w-full text-[0.9375rem]"
          >
            <ArrowRight className="h-4 w-4 rotate-180" strokeWidth={2} aria-hidden="true" />
            Back to your results
          </button>
        )}
        {isOffline && (
          <p className="apple-card p-4 t-footnote">
            You switched other services off. Layovers need real fares, so switch them on again
            under Profile → Settings.
          </p>
        )}
        {!isOffline && (
          <LayoverForm brief={brief} last={last} onSubmit={(request) => void search(request)} />
        )}
      </div>
    );
  }

  const playButton = state.status === "ready" &&
    state.phase === "done" &&
    state.result.options.length > 0 && (
      <button
        type="button"
        onClick={() => setIsReplaying(true)}
        className="apple-btn apple-btn--tinted w-full text-[0.9375rem] min-[1080px]:w-auto"
        style={{ padding: "0 14px" }}
      >
        <Play className="h-4 w-4 fill-current" strokeWidth={2} aria-hidden="true" />
        Play reveal
      </button>
    );

  return (
    <div className="mx-auto w-full max-w-[640px] space-y-4 min-[1080px]:max-w-none">
      <header className="flex flex-wrap items-center justify-between gap-3 px-1 min-[1080px]:justify-start min-[1080px]:gap-3">
        <h1 className="flex items-center gap-2 t-title-1">
          {last?.origin.city}
          <ArrowRight className="h-5 w-5" strokeWidth={2.2} aria-label="to" />
          {last?.destination.city}
        </h1>
        <button
          type="button"
          onClick={backToForm}
          className="apple-btn apple-btn--tinted text-[0.9375rem]"
          style={{ padding: "0 14px" }}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          {state.status === "loading" ? "Cancel" : "Edit Inputs"}
        </button>
        {isWide && playButton}
      </header>

      {isWide && last && state.status !== "ready" && (
        <RouteMap
          origin={last.origin}
          destination={last.destination}
          stops={lastStops}
          isSearching={state.status === "loading"}
        />
      )}
      {state.status === "loading" && (
        <div role="status" className="apple-card flex flex-col items-center gap-3 px-4 py-10 text-center">
          <Loader2
            className="h-6 w-6 animate-spin motion-reduce:animate-none t-accent"
            aria-hidden="true"
          />
          <p className="t-subhead font-semibold">Looking at every day in your window…</p>
          <p className="t-footnote t-secondary max-w-[36ch]">
            Drift checks up to twelve cities on the way and shows each as soon as it has a price.
            Kiwi.com often needs several tries, so this can take a minute or more. If you open
            another app, the search goes on when you come back.
          </p>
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
        <div className="apple-card p-5 space-y-3">
          <p role="alert" className="t-subhead">
            {state.message}
          </p>
          <button
            type="button"
            onClick={searchAgain}
            className="apple-btn apple-btn--prominent"
          >
            Try Again
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <>
          {state.phase !== "searching" && last && (
            <SearchStatus
              inputs={describeRequest(last)}
              searchedAt={state.result.checkedAt}
              notes={[
                state.error ??
                  (state.phase === "interrupted" &&
                    "This search was interrupted. What it found is still here."),
                !isStored && NOT_STORED_NOTE,
              ]}
              actionLabel={state.phase === "interrupted" ? "Continue Search" : "Search Again"}
              onSearch={searchAgain}
            />
          )}
          {!isWide && playButton}
          <Results result={state.result} phase={state.phase} onTryAgain={searchAgain} />
        </>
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
    </div>
  );
}

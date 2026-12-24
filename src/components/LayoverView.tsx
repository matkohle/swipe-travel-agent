"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Loader2,
  Plane,
  Route,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { AirportPicker } from "@/components/AirportPicker";
import { StepperRow } from "@/components/StepperRow";
import { AIRPORTS } from "@/lib/constants/airports";
import {
  LayoverRequestSchema,
  LayoverResponseSchema,
  MAX_STOP_DAYS,
  MAX_WINDOW_DAYS,
  type LayoverOption,
  type LayoverRequest,
  type LayoverResponse,
  type LayoverTicket,
} from "@/lib/layover/types";
import { addDays } from "@/lib/layover/hubs";
import { buildStaySearchLinks } from "@/lib/booking/links";
import { roomsFor } from "@/lib/pricing/stay";
import { formatMoney, type Place, type TripBrief } from "@/types/travel";

const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "0.5px solid var(--separator)",
};
const FIELD_STYLE = { background: "var(--fill-2)", color: "var(--label)" };
const DEFAULT_LEAD_DAYS = 45;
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
    () => last?.destination ?? placeOf(brief.destinationIata)
  );
  const [wishedStop, setWishedStop] = useState<Place | undefined>(last?.wishedStop);
  const [earliest, setEarliest] = useState(
    () => last?.earliest ?? addDays(today, DEFAULT_LEAD_DAYS)
  );
  const [latest, setLatest] = useState(
    () => last?.latest ?? addDays(today, DEFAULT_LEAD_DAYS + DEFAULT_WINDOW_DAYS)
  );
  const [maxStopDays, setMaxStopDays] = useState(last?.maxStopDays ?? 3);
  const [travelers, setTravelers] = useState(last?.travelers ?? Math.min(9, brief.travelers));
  const [error, setError] = useState<string | null>(null);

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

      {error && (
        <p role="alert" className="px-4 t-footnote font-medium" style={{ color: "var(--red-text)" }}>
          {error}
        </p>
      )}
      <button type="submit" className="apple-btn apple-btn--prominent w-full">
        <Route className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
        Find a Stop on the Way
      </button>
      <p className="t-caption-1 t-secondary text-center">
        Real fares from Kiwi.com. No key needed. Takes up to a minute.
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

function OptionCard({ option, request }: { option: LayoverOption; request: LayoverRequest }) {
  const { currency } = request;
  const isCheaper = option.extraCost < 0;
  const flights = option.tickets.flatMap((ticket) => ticket.flights);
  const [first, second] = option.tickets;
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
    <article className="apple-card p-4 space-y-3" aria-label={`Stop in ${option.stop.city}`}>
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
            {showStop(option.hours)} in {option.stop.country}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className="t-title-3 font-bold tabular-nums"
            style={{ color: isCheaper ? "var(--green-text)" : "var(--label)" }}
          >
            {isCheaper
              ? `${formatMoney(-option.extraCost, currency)} cheaper`
              : option.extraCost === 0
                ? "Same price"
                : `+${formatMoney(option.extraCost, currency)}`}
          </p>
          <p className="t-caption-1 t-secondary tabular-nums">
            {formatMoney(option.price, currency)} in total
          </p>
        </div>
      </div>

      {option.usualWaitHours !== undefined && (
        <p className="rounded-[12px] px-3 py-2 t-footnote" style={{ background: "var(--fill-2)" }}>
          Cheap flights on this route change planes here anyway and wait about{" "}
          {Math.round(option.usualWaitHours)} hours. On these days you get{" "}
          {showStop(option.hours)} in the city instead.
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
    </article>
  );
}

function Results({ result }: { result: LayoverResponse }) {
  const { baseline, request, unpriced } = result;
  const isWished = (option: LayoverOption) => option.stop.iata === request.wishedStop?.iata;
  const options = [...result.options].sort((a, b) => Number(isWished(b)) - Number(isWished(a)));
  const { currency } = request;
  const [flight] = baseline.flights;
  return (
    <div className="space-y-4">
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

      {options.length === 0 && (
        <p className="apple-card p-5 t-subhead">
          Drift found no stop with a price for these days. Try a wider window or a longer stop.
        </p>
      )}
      {options.map((option) => (
        <OptionCard key={option.stop.iata} option={option} request={request} />
      ))}
      {unpriced.length > 0 && (
        <p className="px-1 t-caption-1 t-secondary">
          No price found this time for {unpriced.join(", ")}. That can be a gap in the search and
          does not mean there are no flights.
        </p>
      )}
      <p className="px-1 t-caption-1 t-secondary">
        Prices are for {request.travelers === 1 ? "1 person" : `all ${request.travelers} people`}{" "}
        and were looked up on Kiwi.com just now. The stay in the city is not included.
      </p>
    </div>
  );
}

type State =
  | { status: "form" }
  | { status: "loading" }
  | { status: "ready"; result: LayoverResponse }
  | { status: "failed"; message: string };

export function LayoverView({
  brief,
  isOffline,
  onRemember,
}: {
  brief: TripBrief;
  isOffline: boolean;
  onRemember: (request: LayoverRequest) => void;
}) {
  const [state, setState] = useState<State>({ status: "form" });
  const [last, setLast] = useState<LayoverRequest | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [state.status]);

  const search = async (request: LayoverRequest) => {
    setLast(request);
    onRemember(request);
    setState({ status: "loading" });
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const response = await fetch("/api/layovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: abort.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      const parsed = LayoverResponseSchema.safeParse(body);
      if (response.ok && parsed.success) {
        setState({ status: "ready", result: parsed.data });
        return;
      }
      const message = (body as { error?: unknown } | null)?.error;
      setState({
        status: "failed",
        message: typeof message === "string" ? message : "That did not work. Please try again.",
      });
    } catch {
      if (!abort.signal.aborted) {
        setState({ status: "failed", message: "Could not reach Drift. Check your connection." });
      }
    }
  };

  const backToForm = () => {
    abortRef.current?.abort();
    setState({ status: "form" });
  };

  if (state.status === "form") {
    return (
      <div className="mx-auto w-full max-w-[640px] space-y-4">
        {isOffline && (
          <p className="apple-card p-4 t-footnote">
            You switched other services off. Layovers need real fares, so switch them on again
            under Profile → Settings.
          </p>
        )}
        <LayoverForm brief={brief} last={last} onSubmit={(request) => void search(request)} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[640px] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 px-1">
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
      </header>

      {state.status === "loading" && (
        <div role="status" className="apple-card flex flex-col items-center gap-3 px-4 py-10 text-center">
          <Loader2
            className="h-6 w-6 animate-spin motion-reduce:animate-none t-accent"
            aria-hidden="true"
          />
          <p className="t-subhead font-semibold">Looking at every day in your window…</p>
          <p className="t-footnote t-secondary max-w-[36ch]">
            Drift checks up to six cities on the way. This can take up to a minute.
          </p>
        </div>
      )}
      {state.status === "failed" && (
        <div className="apple-card p-5 space-y-3">
          <p role="alert" className="t-subhead">
            {state.message}
          </p>
          <button
            type="button"
            onClick={() => last && void search(last)}
            className="apple-btn apple-btn--prominent"
          >
            Try Again
          </button>
        </div>
      )}
      {state.status === "ready" && <Results result={state.result} />}
    </div>
  );
}

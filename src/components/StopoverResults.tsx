"use client";

import React from "react";
import { BedDouble, Info, Plane, TriangleAlert } from "lucide-react";
import { FlightBookingActions } from "@/components/FlightBookingActions";
import { formatDateRange, formatFlightStopsLabel } from "@/components/cardHelpers";
import { addDays } from "@/lib/stopover/plan";
import {
  formatMoney,
  type Currency,
  type StopoverOption,
  type StopoverResponse,
  type StopoverTicket,
  type UserApiKeys,
} from "@/types/travel";

interface StopoverResultsProps {
  result: StopoverResponse;
  apiKeys: UserApiKeys;
}

const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "1px solid var(--separator)",
};

const nightsLabel = (nights: number) =>
  `${nights} ${nights === 1 ? "night" : "nights"}`;

/** Airline and stops are only known for a fare that was looked up. */
function describeStopoverFlight(
  flight: { airline: string; stops?: number; durationText: string },
  source: StopoverResponse["priceSource"]
): string {
  return source === "live"
    ? `${flight.airline}, ${formatFlightStopsLabel(flight.stops).toLowerCase()}, ${flight.durationText}`
    : flight.durationText;
}

function signedMoney(amount: number, currency: Currency): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return formatMoney(0, currency);
  return `${rounded > 0 ? "+" : "−"}${formatMoney(Math.abs(rounded), currency)}`;
}

function DemoBadge() {
  return (
    <span
      className="rounded-[var(--radius-sm)] px-2 py-0.5 t-caption-2 font-semibold"
      style={{ background: "var(--fill-2)", color: "var(--orange-text)" }}
    >
      Estimate
    </span>
  );
}

function Note({
  icon: Icon,
  children,
}: {
  icon: typeof Info;
  children: React.ReactNode;
}) {
  return (
    <p className="t-footnote flex items-start gap-2">
      <Icon className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function CostRow({
  label,
  value,
  isResult = false,
  isSaving = false,
}: {
  label: string;
  value: string;
  isResult?: boolean;
  isSaving?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 py-1.5 ${
        isResult ? "t-headline" : "t-subhead"
      }`}
      style={
        isResult ? { borderTop: "1px solid var(--separator)" } : undefined
      }
    >
      <dt>{label}</dt>
      <dd
        className="tabular-nums shrink-0"
        style={isSaving ? { color: "var(--green-text)" } : undefined}
      >
        {value}
      </dd>
    </div>
  );
}

function TicketActions({
  ticket,
  currency,
  apiKeys,
}: {
  ticket: StopoverTicket;
  currency: Currency;
  apiKeys: UserApiKeys;
}) {
  return (
    <FlightBookingActions
      apiKeys={apiKeys}
      currency={currency}
      lookup={ticket.bookingLookup}
      searchLink={{
        provider: "Google Flights",
        label: "Check on Google Flights",
        url: ticket.searchUrl,
        kind: "partner-search",
      }}
    />
  );
}

function OptionCard({
  option,
  result,
  apiKeys,
}: {
  option: StopoverOption;
  result: StopoverResponse;
  apiKeys: UserApiKeys;
}) {
  const { currency, totalBudget, destination } = result.request;
  const { stopover, flightDifference, addedStayCost, netDifference } = option;
  const isOutbound = option.direction === "outbound";
  const stays = [
    { city: stopover.city, nights: option.nightsAtStopover },
    { city: destination.city, nights: option.nightsAtDestination },
  ];
  if (!isOutbound) stays.reverse();
  const overBudget =
    totalBudget === undefined ? 0 : option.totalCost - totalBudget;
  const isSeparate = option.ticketType === "separate";

  return (
    <article className="rounded-[var(--radius-lg)] p-4 space-y-3.5" style={CELL_STYLE}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="t-title-3 font-bold">{stopover.city}</h3>
          <p className="t-footnote t-secondary">
            {stopover.country} · stop on the way {isOutbound ? "there" : "back"}
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="t-headline tabular-nums">
            {formatMoney(option.totalCost, currency)}
          </div>
          <div className="t-caption-1 t-secondary">
            {option.isFullyPriced ? "flights + stays" : "stays partly missing"}
          </div>
          {result.priceSource === "demo" && <DemoBadge />}
        </div>
      </header>

      <p className="t-subhead">
        {option.reason}
        {option.reasonSource === "ai" && (
          <span className="t-caption-1 t-secondary"> (written by AI)</span>
        )}
      </p>

      <ol className="grid grid-cols-2 gap-2">
        {stays.map(({ city, nights }) => (
          <li
            key={city}
            className="rounded-[var(--radius-sm)] px-3 py-2"
            style={{ background: "var(--bg-grouped)" }}
          >
            <div className="t-headline tabular-nums">{nightsLabel(nights)}</div>
            <div className="t-caption-1 t-secondary">{city}</div>
          </li>
        ))}
      </ol>

      <dl>
        <CostRow
          label="Flights compared with the round trip"
          value={
            flightDifference === undefined
              ? "No comparison"
              : signedMoney(flightDifference, currency)
          }
          isSaving={(flightDifference ?? 0) < 0}
        />
        <CostRow
          label={`Stay in ${stopover.city}`}
          value={
            addedStayCost === undefined
              ? "Not found"
              : signedMoney(addedStayCost, currency)
          }
        />
        {option.destinationStaySaved !== undefined && (
          <CostRow
            label={`${nightsLabel(option.nightsAtStopover)} fewer in ${destination.city}`}
            value={signedMoney(-option.destinationStaySaved, currency)}
          />
        )}
        <CostRow
          isResult
          label="Whole trip"
          value={
            netDifference === undefined
              ? "Not known"
              : signedMoney(netDifference, currency)
          }
          isSaving={(netDifference ?? 0) < 0}
        />
      </dl>

      <div className="t-footnote t-secondary space-y-1">
        <p>
          {formatMoney(option.flightPrice, currency)} for{" "}
          {isSeparate ? "three separate tickets" : "one multi-city ticket"}
          {option.alternativeFlightPrice !== undefined &&
            ` (${formatMoney(option.alternativeFlightPrice, currency)} as ${
              isSeparate ? "one multi-city ticket" : "separate tickets"
            })`}
          . First flight:{" "}
          {describeStopoverFlight(option.firstFlight, result.priceSource)}.
        </p>
        {totalBudget !== undefined && (
          <p>
            {overBudget > 0
              ? `${formatMoney(overBudget, currency)} over your budget.`
              : "Within your budget."}
          </p>
        )}
      </div>

      {isSeparate && (
        <Note icon={TriangleAlert}>
          Separate tickets: if one flight is late or cancelled, the next airline
          does not have to help you. You also collect and check in your bags
          again.
        </Note>
      )}

      {option.tickets.map((ticket, index) => (
        <div key={ticket.searchUrl}>
          {ticket.leg && (
            <p className="t-subhead font-medium tabular-nums">
              {index + 1}. {ticket.leg.originIata} → {ticket.leg.destinationIata}{" "}
              · {formatMoney(ticket.price, currency)}
            </p>
          )}
          <TicketActions ticket={ticket} currency={currency} apiKeys={apiKeys} />
        </div>
      ))}

      {option.stopoverStay && (
        <Note icon={BedDouble}>
          {option.stopoverStay.name},{" "}
          {formatMoney(option.stopoverStay.totalPrice, currency)} for{" "}
          {nightsLabel(option.stopoverStay.nights)}
          {option.stopoverStay.url && (
            <>
              {" · "}
              <a
                href={option.stopoverStay.url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative font-medium before:absolute before:-inset-x-2 before:-inset-y-3.5"
                style={{ color: "var(--accent-text)" }}
              >
                View stay
              </a>
            </>
          )}
        </Note>
      )}
    </article>
  );
}

function getVerdict({
  options,
  beatsBaseline,
  request,
  priceSource,
}: StopoverResponse): string {
  if (options.length === 0) return "No stopover could be priced.";
  if (beatsBaseline === null) {
    return "These stopovers can't be fully compared with the normal round trip.";
  }
  if (!beatsBaseline) {
    return "No stopover beats the normal round trip. These are the cheapest ones.";
  }
  const best = options.reduce((a, b) =>
    (b.netDifference ?? 0) < (a.netDifference ?? 0) ? b : a
  );
  const saving = formatMoney(
    Math.abs(best.netDifference ?? 0),
    request.currency
  );
  return priceSource === "demo"
    ? `By our rough estimate, stopping in ${best.stopover.city} could make the whole trip about ${saving} cheaper.`
    : `Stopping in ${best.stopover.city} makes the whole trip ${saving} cheaper.`;
}

export function StopoverResults({ result, apiKeys }: StopoverResultsProps) {
  const { request, baseline, options } = result;
  const { currency, origin, destination } = request;
  const isDemo = result.priceSource === "demo";

  return (
    <div className="space-y-4">
      <p className="px-1 t-headline" role="status">
        {getVerdict(result)}
      </p>

      {isDemo && (
        <div className="rounded-[var(--radius-lg)] px-4 py-3" style={CELL_STYLE}>
          <Note icon={Info}>
            Rough estimates from distance, season and city cost level. No fare or
            hotel was checked, so treat the comparison as a hint.
          </Note>
        </div>
      )}

      {result.issues.length > 0 && (
        <div className="rounded-[var(--radius-lg)] px-4 py-3 space-y-2" style={CELL_STYLE}>
          {result.issues.map((issue) => (
            <Note key={issue} icon={TriangleAlert}>
              {issue}
            </Note>
          ))}
        </div>
      )}

      <section className="rounded-[var(--radius-lg)] p-4 space-y-2" style={CELL_STYLE}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="t-headline">Normal round trip</h2>
            <p className="t-footnote t-secondary">
              {origin.iata} ⇄ {destination.iata} ·{" "}
              {nightsLabel(request.totalNights)} in {destination.city}
            </p>
          </div>
          {baseline && (
            <div className="text-right shrink-0">
              <div className="t-headline tabular-nums">
                {formatMoney(baseline.totalCost, currency)}
              </div>
              <div className="t-caption-1 t-secondary">
                {baseline.destinationStay ? "flights + stay" : "flights only"}
              </div>
              {isDemo && <DemoBadge />}
            </div>
          )}
        </div>
        {baseline ? (
          <>
            <Note icon={Plane}>
              {formatMoney(baseline.flightPrice, currency)} for the flights,{" "}
              {describeStopoverFlight(baseline, result.priceSource)} on the way
              there
            </Note>
            {baseline.destinationStay ? (
              <Note icon={BedDouble}>
                {baseline.destinationStay.name},{" "}
                {formatMoney(baseline.destinationStay.totalPrice, currency)}
              </Note>
            ) : (
              <Note icon={Info}>
                No stay price found in {destination.city}, so the nights you
                save there are not counted below.
              </Note>
            )}
            <TicketActions
              ticket={baseline.ticket}
              currency={currency}
              apiKeys={apiKeys}
            />
          </>
        ) : (
          <Note icon={Info}>
            No price found for the normal round trip, so savings can&apos;t be
            shown.
          </Note>
        )}
      </section>

      {options.length > 0 && (
        <>
          <section className="space-y-3" aria-label="Stopover options">
            {options.map((option) => (
              <OptionCard
                key={option.id}
                option={option}
                result={result}
                apiKeys={apiKeys}
              />
            ))}
          </section>
          <div className="rounded-[var(--radius-lg)] px-4 py-3" style={CELL_STYLE}>
            <Note icon={TriangleAlert}>
              Leaving the airport means entering the country. Check the visa
              rules for {options.map((o) => o.stopover.country).join(", ")} with
              your passport before you book.
            </Note>
          </div>
        </>
      )}

      <p className="px-1 t-caption-1 t-secondary">
        {formatDateRange(
          request.startDate,
          addDays(request.startDate, request.totalNights)
        )}
        {" · "}
        {isDemo
          ? "Estimates only, nothing was looked up"
          : `${result.searchesUsed} of ${result.searchLimit} API searches used`}
        . Prices are for {request.travelers}{" "}
        {request.travelers === 1 ? "traveler" : "travelers"} and can change
        until you book.
      </p>
    </div>
  );
}

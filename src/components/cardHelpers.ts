import { BUDGET_FLEXIBILITY } from "@/lib/pricing/budget";
import { formatPrice, formatPriceRange } from "@/lib/pricing/price";
import {
  ACCOMMODATION_LABELS,
  type DayPlan,
  type ItineraryCard,
  type FlightSummary,
  type Price,
  type StaySummary,
  formatMoney,
} from "@/types/travel";

export interface CardPriceRanges {
  exclRangeLabel: string;
  inclRangeLabel: string;
  stayRangeLabel: string;
  activitiesTotal: number;
}

/**
 * Returns up to 3 distinct stay options for an itinerary, falling back to `[card.stay]`.
 */
export function getStayOptions(card: ItineraryCard): StaySummary[] {
  if (card.stayOptions && card.stayOptions.length > 0) {
    return card.stayOptions;
  }
  return [card.stay];
}

/** "€448" for a price somebody looked up, "~€448" for an estimate. */
export function showPrice(price: Price): string {
  if (price.high === 0) return "Free";
  const figure = formatMoney(price.amount, price.currency);
  return price.basis === "estimate" ? `~${figure}` : figure;
}

/** "usually €340 – €880", so that nobody takes an estimate for an offer. */
export const showUsualRange = (price: Price): string | null =>
  price.basis === "estimate" && price.high > price.low
    ? `usually ${formatPrice(price)}`
    : null;

/**
 * Trip totals from the cheapest to the dearest stay a person can pick, with and
 * without things to do. An estimate anywhere marks the whole range with "~".
 */
export function getPriceRanges(card: ItineraryCard): CardPriceRanges {
  const stays = getStayOptions(card).map((stay) => stay.price.amount);
  const activitiesTotal = Math.round(getActivitiesTotal(card));
  const mark = (prices: Price[]) =>
    prices.some(({ basis }) => basis === "estimate") ? "~" : "";
  const trip = mark([card.flight.price, card.stay.price]);
  const all = trip || mark(card.activities.map(({ price }) => price));
  const range = (extra: number, sign: string) =>
    sign +
    formatPriceRange(
      Math.min(...stays) + extra,
      Math.max(...stays) + extra,
      card.currency
    );
  return {
    exclRangeLabel: range(card.flight.price.amount, trip),
    inclRangeLabel: range(card.flight.price.amount + activitiesTotal, all),
    stayRangeLabel: range(0, mark([card.stay.price])),
    activitiesTotal,
  };
}

export interface BudgetStatus {
  label: string;
  isOver: boolean;
}

/** Compares a trip total with the budget it was found with. Null without a budget. */
export function getBudgetStatus(
  card: ItineraryCard,
  total: number = card.estimatedTotal
): BudgetStatus | null {
  if (card.budgetDelta === undefined) return null;
  const budget = Math.round(card.estimatedTotal + card.budgetDelta);
  const difference = Math.round(budget - total);
  const figure = formatMoney(Math.abs(difference), card.currency);
  const about = hasEstimates(card) ? "About " : "";
  const say = (text: string) => about + (about ? text : text[0].toUpperCase() + text.slice(1));
  if (difference >= 0) return { label: say(`${figure} under budget`), isOver: false };
  return total <= budget * BUDGET_FLEXIBILITY
    ? { label: say(`${figure} over, close to budget`), isOver: false }
    : { label: say(`${figure} over budget`), isOver: true };
}

/** Says at a glance which prices are real. */
export function getLiveGroundingBadge(card: ItineraryCard): {
  label: string;
  isLive: boolean;
} {
  const isFlightLive = card.flight.price.basis !== "estimate";
  const isStayLive = card.stay.price.basis !== "estimate";
  if (isFlightLive && isStayLive) return { label: "Live prices", isLive: true };
  if (isFlightLive) return { label: "Live flight", isLive: true };
  if (isStayLive) return { label: "Live hotel", isLive: true };
  return { label: "Estimate", isLive: false };
}

/** True when any part of the trip total was not looked up. */
export function hasEstimates(card: ItineraryCard): boolean {
  return [card.flight, card.stay, ...card.activities].some(
    (item) => item.price.basis === "estimate"
  );
}

/** "Hotel type · area" for a real listing, what to expect for a comfort level. */
export function describeStay(stay: StaySummary): string {
  return stay.comfortLevel
    ? [...stay.highlights.slice(0, 1), "no specific hotel"].join(" · ")
    : `${ACCOMMODATION_LABELS[stay.type]} · ${stay.neighborhood}`;
}

export function getActivitiesTotal(card: ItineraryCard): number {
  return card.activities.reduce(
    (sum, item) => sum + Math.max(0, item.price.amount),
    0
  );
}

/** Where a price comes from, with the date only if it was looked up. */
export function formatPriceSource(price: Price): string {
  return price.checkedAt
    ? `${price.sourceLabel} · ${formatCheckedTime(price.checkedAt)}`
    : price.sourceLabel;
}

/** "Jan 14" */
export const formatStart = (iso: string): string =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    Date.parse(iso)
  );

/** What the one price on a card covers, and whether anyone looked it up. */
export function describeCardPrice(card: ItineraryCard): string {
  const isLive =
    card.flight.price.basis === "live" && card.stay.price.basis === "live";
  const people = card.travelers === 1 ? "1 person" : `${card.travelers} people`;
  const { nights, comfortLevel } = card.stay;
  return `${isLive ? "Live price" : "Estimate"} for ${people}: flight and ${nights} ${nights === 1 ? "night" : "nights"}${
    comfortLevel ? `, ${comfortLevel} stay` : ""
  }`;
}

/** Formats an ISO timestamp as "Checked 24 Dec, 14:55". */
function formatCheckedTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Check time unknown";
  const timeText = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(parsed);
  return `Checked ${timeText}`;
}

export function formatFlightStopsLabel(stops: number | undefined): string {
  if (stops === undefined) return "Stops depend on the flight";
  if (stops === 0) return "Nonstop";
  if (stops === 1) return "1 stop";
  return `${stops} stops`;
}

/** "Airline · 2h 35m · Nonstop" for a live fare, else only the time in the air. */
export function describeFlight(flight: FlightSummary): string {
  if (flight.price.basis === "estimate") {
    return flight.durationText[0].toUpperCase() + flight.durationText.slice(1);
  }
  return [
    flight.airline,
    flight.departureTime && flight.arrivalTime
      ? `${flight.departureTime} → ${flight.arrivalTime}`
      : flight.durationText,
    ...(flight.stops !== undefined ? [formatFlightStopsLabel(flight.stops)] : []),
  ].join(" · ");
}

export function formatDayLabel({ day, lastDay }: DayPlan): string {
  return lastDay ? `Day ${day} to ${lastDay}` : `Day ${day}`;
}

export function formatDateRange(startIso: string, endIso: string): string {
  const start = new Date(`${startIso}T12:00:00Z`);
  const end = new Date(`${endIso}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} → ${endIso}`;
  }

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();

  if (sameMonth) {
    const startMonthDay = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(start);
    return `${startMonthDay} – ${end.getUTCDate()}, ${end.getUTCFullYear()}`;
  }

  if (sameYear) {
    const startFormatted = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(start);
    const endFormatted = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(end);
    return `${startFormatted} – ${endFormatted}`;
  }

  const startWithYear = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(start);
  const endWithYear = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(end);

  return `${startWithYear} – ${endWithYear}`;
}

export function formatItinerarySummaryText(
  card: ItineraryCard,
  selectedStayOverride?: StaySummary
): string {
  const activeStay = selectedStayOverride ?? card.stay;
  const activitiesTotal = getActivitiesTotal(card);
  const ranges = getPriceRanges({ ...card, stay: activeStay, stayOptions: [activeStay] });
  const budgetLabel = getBudgetStatus(
    card,
    card.flight.price.amount + activeStay.price.amount + activitiesTotal
  )?.label;
  const describe = (price: Price) =>
    `${formatPrice(price)}, ${formatPriceSource(price)}`;

  const lines = [
    `${card.destinationCity}, ${card.destinationCountry} (${card.destinationIata})`,
    `${formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} · ${card.durationDays} days · ${card.travelers} ${card.travelers === 1 ? "guest" : "guests"}`,
    activitiesTotal > 0
      ? `Total: ${ranges.exclRangeLabel}${budgetLabel ? `, ${budgetLabel}` : ""} (${ranges.inclRangeLabel} with activities)`
      : `Total: ${ranges.exclRangeLabel}${budgetLabel ? ` (${budgetLabel})` : ""}`,
    "",
    `Flight: ${card.flight.routeSummary}, ${describeFlight(card.flight)} (${describe(card.flight.price)})`,
    `Stay: ${activeStay.name} (${describeStay(activeStay)}) — ${activeStay.nights} nights (${describe(activeStay.price)})`,
  ];

  if (card.activities.length > 0) {
    lines.push(
      `Activities (${card.activities.length}): ${hasEstimates(card) ? "about " : ""}${formatMoney(activitiesTotal, card.currency)}`
    );
  }

  lines.push("", "Day-by-Day Plan:");
  for (const day of card.dayByDay) {
    lines.push(`${formatDayLabel(day)}: ${day.title} — ${day.summary}`);
  }

  lines.push("", `Trade-off: ${card.honestTradeOff}`);
  lines.push("Check the final price on the booking site before you pay.");
  return lines.join("\n");
}

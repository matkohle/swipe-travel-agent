import { describeFit } from "@/lib/pricing/budget";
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

const sumOf = (prices: Price[], end: "low" | "high") =>
  prices.reduce((sum, price) => sum + price[end], 0);

/**
 * Trip totals with and without activities. An estimated stay gives the range of
 * the chosen comfort level, live stays the range across the listings.
 */
export function getPriceRanges(
  card: ItineraryCard,
  selectedStay: StaySummary = card.stay
): CardPriceRanges {
  const optionPrices = getStayOptions(card).map((stay) => stay.price);
  const stayPrices =
    selectedStay.price.basis === "estimate"
      ? [selectedStay.price]
      : optionPrices;
  const lowOf = (prices: Price[]) => Math.min(...prices.map((p) => p.low));
  const highOf = (prices: Price[]) => Math.max(...prices.map((p) => p.high));
  const activities = card.activities.map((activity) => activity.price);

  const low = card.flight.price.low + lowOf(stayPrices);
  const high = card.flight.price.high + highOf(stayPrices);
  return {
    exclRangeLabel: formatPriceRange(low, high, card.currency),
    inclRangeLabel: formatPriceRange(
      low + sumOf(activities, "low"),
      high + sumOf(activities, "high"),
      card.currency
    ),
    stayRangeLabel: formatPriceRange(
      lowOf(optionPrices),
      highOf(optionPrices),
      card.currency
    ),
  };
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

/**
 * What flight and stay mean for the budget the trip was found with, e.g. "might fit
 * your €350". That budget is `estimatedTotal + budgetDelta`. Null without a budget.
 */
export function getBudgetFit(
  card: ItineraryCard,
  selectedStay: StaySummary = card.stay
): string | null {
  if (card.budgetDelta === undefined) return null;
  return describeFit(
    {
      low: card.flight.price.low + selectedStay.price.low,
      high: card.flight.price.high + selectedStay.price.high,
    },
    Math.round(card.estimatedTotal + card.budgetDelta),
    card.currency
  );
}

/** The same verdict as on the card in the deck: what the cheapest stay makes possible. */
export function describeBudgetFit(card: ItineraryCard): string | null {
  const shown = getBudgetFit(card);
  const cheapest = getStayOptions(card).reduce((best, stay) =>
    stay.price.amount < best.price.amount ? stay : best
  );
  const best = getBudgetFit(card, cheapest);
  return best && best !== shown ? `with the cheapest stay: ${best}` : shown;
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

/**
 * The trip with the stay to start from: the comfortable one, or the cheapest if
 * the comfortable one is over the budget. Each stay keeps its own price.
 */
export function withStayForBudget(card: ItineraryCard): ItineraryCard {
  if (card.budgetDelta === undefined) return card;
  const budget = card.estimatedTotal + card.budgetDelta;
  if (card.flight.price.amount + card.stay.price.amount <= budget) return card;
  const cheapest = getStayOptions(card).reduce((best, stay) =>
    stay.price.amount < best.price.amount ? stay : best
  );
  if (cheapest.price.amount >= card.stay.price.amount) return card;
  const saving = card.stay.price.amount - cheapest.price.amount;
  return {
    ...card,
    stay: cheapest,
    estimatedTotal: Math.round(card.estimatedTotal - saving),
    budgetDelta: Math.round(card.budgetDelta + saving),
  };
}

/** What the one price on a card covers, and whether anyone looked it up. */
export function describeCardPrice(card: ItineraryCard): string {
  const isLive =
    card.flight.price.basis === "live" && card.stay.price.basis === "live";
  const people = card.travelers === 1 ? "1 person" : `${card.travelers} people`;
  const { nights, comfortLevel } = card.stay;
  return `${isLive ? "Live price" : "Estimate"} for ${people}: flight and ${nights} ${nights === 1 ? "night" : "nights"}${
    comfortLevel && comfortLevel !== "comfortable" ? `, ${comfortLevel} stay` : ""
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
  if (flight.price.basis === "estimate") return flight.durationText;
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
  const ranges = getPriceRanges(
    { ...card, stayOptions: [activeStay] },
    activeStay
  );
  const budgetLabel = getBudgetFit(card, activeStay);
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

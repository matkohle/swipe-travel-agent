import { formatPrice, formatPriceRange } from "@/lib/pricing/price";
import {
  ACCOMMODATION_LABELS,
  ItineraryCard,
  type FlightSummary,
  type Price,
  StaySummary,
  formatMoney,
} from "@/types/travel";

export interface BudgetStatus {
  isOver: boolean;
  isExact: boolean;
  label: string;
}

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
 * Computes human-readable cost-vs-budget status using the canonical
 * `budgetDelta = totalBudget - estimatedTotal` contract
 * (positive = under budget headroom, negative = over budget).
 */
export function getBudgetStatus(
  card: ItineraryCard,
  selectedTotalOverride?: number
): BudgetStatus {
  const headroom =
    selectedTotalOverride !== undefined
      ? Math.round(card.estimatedTotal + card.budgetDelta - selectedTotalOverride)
      : Math.round(card.budgetDelta);

  const about = hasEstimates(card) ? "About " : "";
  if (headroom === 0) {
    return {
      isOver: false,
      isExact: true,
      label: "On budget",
    };
  }
  if (headroom > 0) {
    return {
      isOver: false,
      isExact: false,
      label: `${about}${formatMoney(headroom, card.currency)} under budget`,
    };
  }
  return {
    isOver: true,
    isExact: false,
    label: `${about}${formatMoney(Math.abs(headroom), card.currency)} over budget`,
  };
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

export function getLiveGroundingBadge(card: ItineraryCard): {
  label: "Live Prices" | "Live Fare" | "Live Stay" | "Estimated Prices";
  isLive: boolean;
} {
  const isLiveFlight = card.flight.price.basis === "live";
  const isLiveStay = card.stay.price.basis === "live";
  if (isLiveFlight && isLiveStay) return { label: "Live Prices", isLive: true };
  if (isLiveFlight) return { label: "Live Fare", isLive: true };
  if (isLiveStay) return { label: "Live Stay", isLive: true };
  return { label: "Estimated Prices", isLive: false };
}

export function formatFlightStopsLabel(stops: number | undefined): string {
  if (stops === undefined) return "Stops depend on the flight";
  if (stops === 0) return "Nonstop";
  if (stops === 1) return "1 stop";
  return `${stops} stops`;
}

/** "Airline · 2h 35m · Nonstop", leaving out what is not known. */
export function describeFlight(flight: FlightSummary): string {
  return [
    flight.airline,
    flight.departureTime && flight.arrivalTime
      ? `${flight.departureTime} → ${flight.arrivalTime}`
      : flight.durationText,
    ...(flight.stops !== undefined ? [formatFlightStopsLabel(flight.stops)] : []),
  ].join(" · ");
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
  const totalCost =
    card.flight.price.amount + activeStay.price.amount + activitiesTotal;
  const ranges = getPriceRanges(
    { ...card, stayOptions: [activeStay] },
    activeStay
  );
  const budgetLabel = getBudgetStatus(card, totalCost).label;
  const describe = (price: Price) =>
    `${formatPrice(price)}, ${formatPriceSource(price)}`;

  const lines = [
    `${card.destinationCity}, ${card.destinationCountry} (${card.destinationIata})`,
    `${formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} · ${card.durationDays} days · ${card.travelers} ${card.travelers === 1 ? "guest" : "guests"}`,
    activitiesTotal > 0
      ? `Total: ${ranges.exclRangeLabel} excl. activities (${ranges.inclRangeLabel} incl. activities · ${budgetLabel})`
      : `Total: ${ranges.exclRangeLabel} (${budgetLabel})`,
    "",
    `Flight: ${card.flight.airline} — ${card.flight.routeSummary} (${describe(card.flight.price)})`,
    `Stay: ${activeStay.name} (${describeStay(activeStay)}) — ${activeStay.nights} nights (${describe(activeStay.price)})`,
  ];

  if (card.activities.length > 0) {
    lines.push(
      `Activities (${card.activities.length}): ${hasEstimates(card) ? "about " : ""}${formatMoney(activitiesTotal, card.currency)}`
    );
  }

  lines.push("", "Day-by-Day Plan:");
  for (const day of card.dayByDay) {
    lines.push(`Day ${day.day}: ${day.title} — ${day.summary}`);
  }

  lines.push("", `Trade-off: ${card.honestTradeOff}`);
  lines.push("Verify live totals on booking partner pages before checkout.");
  return lines.join("\n");
}

import {
  ACCOMMODATION_LABELS,
  ItineraryCard,
  StaySummary,
  formatMoney,
} from "@/types/travel";

export interface BudgetStatus {
  isOver: boolean;
  isExact: boolean;
  label: string;
}

export interface CardPriceRanges {
  flightPrice: number;
  minStay: number;
  maxStay: number;
  activitiesTotal: number;
  exclMin: number;
  exclMax: number;
  inclMin: number;
  inclMax: number;
  isStayRange: boolean;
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

/**
 * Computes flight + min/max stay ranges excluding and including activities.
 */
export function getPriceRanges(card: ItineraryCard): CardPriceRanges {
  const stayOptions = getStayOptions(card);
  const stayPrices = stayOptions.map((opt) => Math.max(0, opt.price.amount));
  const minStay = Math.min(...stayPrices);
  const maxStay = Math.max(...stayPrices);
  const flightPrice = Math.max(0, card.flight.price.amount);
  const activitiesTotal = getActivitiesTotal(card);

  const exclMin = Math.round(flightPrice + minStay);
  const exclMax = Math.round(flightPrice + maxStay);
  const inclMin = Math.round(exclMin + activitiesTotal);
  const inclMax = Math.round(exclMax + activitiesTotal);
  const isStayRange = exclMax > exclMin;

  const exclRangeLabel = isStayRange
    ? `${formatMoney(exclMin, card.currency)} – ${formatMoney(exclMax, card.currency)}`
    : formatMoney(exclMin, card.currency);

  const inclRangeLabel = isStayRange
    ? `${formatMoney(inclMin, card.currency)} – ${formatMoney(inclMax, card.currency)}`
    : formatMoney(inclMin, card.currency);

  const stayRangeLabel = isStayRange
    ? `${formatMoney(minStay, card.currency)} – ${formatMoney(maxStay, card.currency)}`
    : formatMoney(minStay, card.currency);

  return {
    flightPrice,
    minStay,
    maxStay,
    activitiesTotal,
    exclMin,
    exclMax,
    inclMin,
    inclMax,
    isStayRange,
    exclRangeLabel,
    inclRangeLabel,
    stayRangeLabel,
  };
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
      label: `Under by ${formatMoney(headroom, card.currency)}`,
    };
  }
  return {
    isOver: true,
    isExact: false,
    label: `${formatMoney(Math.abs(headroom), card.currency)} over budget`,
  };
}

export function getActivitiesTotal(card: ItineraryCard): number {
  return card.activities.reduce(
    (sum, item) => sum + Math.max(0, item.price.amount),
    0
  );
}

/**
 * Formats an ISO timestamp cleanly as "Checked 14:55" without dumping raw ISO strings.
 */
export function formatCheckedTime(iso: string): string {
  const trimmed = iso?.trim();
  if (!trimmed) return "Checked recently";
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return "Checked recently";
  }
  const timeText = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    hourCycle: "h23",
  }).format(parsed);
  return `Checked ${timeText}`;
}

export function getLiveGroundingBadge(card: ItineraryCard): {
  label: "Live Fare" | "Search Grounded" | "Demo Preview";
  isLive: boolean;
} {
  if (
    card.flight.isLivePrice ||
    card.stay.isLivePrice ||
    card.groundingMode === "live-serpapi" ||
    card.groundingMode === "live-searchapi" ||
    card.groundingMode === "live-apify"
  ) {
    return { label: "Live Fare", isLive: true };
  }
  if (card.groundingMode !== "offline-demo" && card.providerUsed !== "demo") {
    return { label: "Search Grounded", isLive: true };
  }
  return { label: "Demo Preview", isLive: false };
}

export function formatFlightStopsLabel(stops: number): string {
  if (stops === 0) return "Nonstop";
  if (stops === 1) return "1 stop";
  return `${stops} stops`;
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
  const exclTotal = card.flight.price.amount + activeStay.price.amount;
  const totalCost = exclTotal + activitiesTotal;
  const flightCost = formatMoney(
    card.flight.price.amount,
    card.flight.price.currency
  );
  const stayCost = formatMoney(
    activeStay.price.amount,
    activeStay.price.currency
  );

  const lines = [
    `${card.destinationCity}, ${card.destinationCountry} (${card.destinationIata})`,
    `${formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} · ${card.durationDays} days · ${card.travelers} ${card.travelers === 1 ? "guest" : "guests"}`,
    activitiesTotal > 0
      ? `Total: ${formatMoney(exclTotal, card.currency)} excl. activities (${formatMoney(totalCost, card.currency)} incl. activities · ${getBudgetStatus(card, totalCost).label})`
      : `Total: ${formatMoney(exclTotal, card.currency)} (${getBudgetStatus(card, totalCost).label})`,
    "",
    `Flight: ${card.flight.airline} — ${card.flight.routeSummary} (${flightCost})`,
    `Stay: ${activeStay.name} (${ACCOMMODATION_LABELS[activeStay.type]}, ${activeStay.neighborhood}) — ${activeStay.nights} nights (${stayCost})`,
  ];

  if (card.activities.length > 0) {
    lines.push(
      `Activities (${card.activities.length}): ${formatMoney(activitiesTotal, card.currency)}`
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

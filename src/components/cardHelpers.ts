import {
  ACCOMMODATION_LABELS,
  ItineraryCard,
  formatMoney,
} from "@/types/travel";

export interface BudgetStatus {
  isOver: boolean;
  isExact: boolean;
  label: string;
}

/**
 * Computes human-readable cost-vs-budget status using the canonical
 * `budgetDelta = totalBudget - estimatedTotal` contract
 * (positive = under budget headroom, negative = over budget).
 */
export function getBudgetStatus(card: ItineraryCard): BudgetStatus {
  const headroom = Math.round(card.budgetDelta);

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
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} → ${endIso}`;
  }
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  const startFormatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(start);

  const endFormatted = new Intl.DateTimeFormat("en-US", {
    month: sameMonth ? undefined : "short",
    day: "numeric",
    year: "numeric",
  }).format(end);

  return `${startFormatted} – ${endFormatted}`;
}

export function formatItinerarySummaryText(card: ItineraryCard): string {
  const total = formatMoney(card.estimatedTotal, card.currency);
  const flightCost = formatMoney(card.flight.price.amount, card.flight.price.currency);
  const stayCost = formatMoney(card.stay.price.amount, card.stay.price.currency);
  const activitiesTotal = getActivitiesTotal(card);

  const lines = [
    `${card.destinationCity}, ${card.destinationCountry} (${card.destinationIata})`,
    `${formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} · ${card.durationDays} days · ${card.travelers} ${card.travelers === 1 ? "guest" : "guests"}`,
    `Estimated Total: ${total} (${getBudgetStatus(card).label})`,
    "",
    `Flight: ${card.flight.airline} — ${card.flight.routeSummary} (${flightCost})`,
    `Stay: ${card.stay.name} (${ACCOMMODATION_LABELS[card.stay.type]}, ${card.stay.neighborhood}) — ${card.stay.nights} nights (${stayCost})`,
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
  lines.push("Note: Estimates only — verify live totals on booking partner pages.");
  return lines.join("\n");
}

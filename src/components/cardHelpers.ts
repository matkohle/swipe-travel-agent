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

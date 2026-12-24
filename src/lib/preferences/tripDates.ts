import type { TripBrief } from "@/types/travel";

export const DEFAULT_WINDOW = "Next 3 months";
const DAY_MS = 86_400_000;

/** Local calendar date as YYYY-MM-DD, `offsetDays` from today. */
export function isoDateFromToday(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The travel windows offered: soon, then the coming months by name. */
export function getTravelWindows(today = new Date()): string[] {
  const month = new Intl.DateTimeFormat("en-US", { month: "long" });
  return [
    DEFAULT_WINDOW,
    // Eleven, as the twelfth would have the name of the current month.
    ...Array.from({ length: 11 }, (_, index) =>
      month.format(new Date(today.getFullYear(), today.getMonth() + index + 1, 1))
    ),
  ];
}

/** Why the exact dates cannot be used, or null if they can. */
export function findDateProblem(
  startDate = "",
  endDate = "",
  today = isoDateFromToday()
): string | null {
  if (!startDate || !endDate) return "Choose the day you leave and the day you return.";
  if (startDate < today) return "That day has passed. Choose a later one.";
  if (endDate <= startDate) return "The return must be after the departure.";
  const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS;
  return days > 21 ? "Drift plans trips of up to 21 days." : null;
}

/** Exact dates that have passed become a flexible search of the same length. */
export function renewPastDates(brief: TripBrief, today = isoDateFromToday()): TripBrief {
  const { timeframeMode, startDate, endDate } = brief;
  if (timeframeMode !== "exact" || !startDate || startDate >= today) return brief;
  const nights = endDate
    ? Math.round((Date.parse(endDate) - Date.parse(startDate)) / DAY_MS)
    : brief.flexibleDays;
  return {
    ...brief,
    timeframeMode: "flexible",
    startDate: undefined,
    endDate: undefined,
    flexibleDays: Math.min(21, Math.max(2, nights)),
    flexibleWindow: DEFAULT_WINDOW,
  };
}

export function describeWhen(brief: TripBrief): string {
  if (brief.timeframeMode === "exact" && brief.startDate && brief.endDate) {
    const isThisYear = brief.endDate.startsWith(String(new Date().getFullYear()));
    const format = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      ...(isThisYear ? {} : { year: "2-digit" }),
      timeZone: "UTC",
    });
    return `${format.format(Date.parse(brief.startDate))} to ${format.format(Date.parse(brief.endDate))}`;
  }
  return brief.flexibleWindow.replace(/^Next/, "next");
}

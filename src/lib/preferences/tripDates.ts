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
    ...[1, 2, 3, 4].map((offset) =>
      month.format(new Date(today.getFullYear(), today.getMonth() + offset, 1))
    ),
  ];
}

/** Why the exact dates cannot be used, or null if they can. */
export function findDateProblem(startDate = "", endDate = ""): string | null {
  if (!startDate || !endDate) return "Choose the day you leave and the day you return.";
  if (endDate <= startDate) return "The return must be after the departure.";
  const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS;
  return days > 21 ? "Drift plans trips of up to 21 days." : null;
}

export function describeWhen(brief: TripBrief): string {
  if (brief.timeframeMode === "exact" && brief.startDate && brief.endDate) {
    const format = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    return `${format.format(Date.parse(brief.startDate))} to ${format.format(Date.parse(brief.endDate))}`;
  }
  return brief.flexibleWindow.replace(/^Next/, "next");
}

import type { DayPlan } from "@/types/travel";

const DAY_MS = 86_400_000;

/** YYYY-MM-DD, `days` after another one. */
export const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0, 10);

const DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** The calendar days an entry of the plan stands for, e.g. "Fri 15 Jan". */
export function planDates({ day, lastDay }: DayPlan, startDate: string) {
  const first = addDays(startDate, day - 1);
  const last = addDays(startDate, (lastDay ?? day) - 1);
  const format = (iso: string) => DAY.format(Date.parse(iso)).replace(",", "");
  return {
    first,
    last,
    label: first === last ? format(first) : `${format(first)} to ${format(last)}`,
  };
}

import { formatThingPrice } from "@/lib/pricing/price";
import { addDays, planDates } from "@/lib/trip/dates";
import type { ActivityItem, DayPlan, ItineraryCard } from "@/types/travel";

/*
 * A trip as a calendar file (RFC 5545). Everything is an all-day entry, because
 * Drift knows no times, and none of it blocks the calendar, because nothing is booked.
 */

const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

/** Lines may have 75 bytes. The rest goes on the next line after a space. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      parts.push(part);
      part = " ";
      size = 1;
    }
    part += char;
    size += bytes;
  }
  return [...parts, part].join("\r\n");
}

const compact = (iso: string) => iso.replaceAll("-", "");

/** The things to do on the days of one entry of the plan. */
export const activitiesOf = (day: DayPlan, activities: ActivityItem[]) =>
  activities.filter((item) => day.activityIds.includes(item.id) || item.day === day.day);

/** When it takes place. Most of a day is not "Morning". */
export const whenOf = ({ timeOfDay, durationText }: ActivityItem): string =>
  parseFloat(durationText) >= 7 ? "All day" : timeOfDay;

export function tripCalendar(card: ItineraryCard, now = new Date()): string {
  const { destinationCity: city, destinationCountry, resolvedStartDate: start } = card;
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const id = `${card.destinationIata}-${compact(start)}-${compact(card.resolvedEndDate)}`.toLowerCase();

  const event = (
    key: string,
    first: string,
    last: string,
    summary: string,
    description: string
  ) => [
    "BEGIN:VEVENT",
    `UID:${id}-${key}@drift`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(first)}`,
    // The end is the first day that no longer belongs to it.
    `DTEND;VALUE=DATE:${compact(addDays(last, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `LOCATION:${escapeText(`${city}, ${destinationCountry}`)}`,
    "STATUS:TENTATIVE",
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];

  const links = [
    ["Look for flights", card.flight.bookingLinks[0]],
    ["Look for a stay", card.stay.bookingLinks[0]],
  ].flatMap(([label, link]) => (typeof link === "object" ? [`${label}: ${link.url}`] : []));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Drift//Trip plan//EN",
    "CALSCALE:GREGORIAN",
    ...event(
      "trip",
      start,
      card.resolvedEndDate,
      `${city} (idea, not booked)`,
      ["Planned with Drift. Nothing is booked.", ...links].join("\n")
    ),
    ...card.dayByDay.flatMap((day) => {
      const { first, last } = planDates(day, start);
      // A plan can be longer than the trip when a model wrote it.
      if (first > card.resolvedEndDate) return [];
      const things = activitiesOf(day, card.activities).map(
        (item) => `${whenOf(item)}: ${item.title}, ${formatThingPrice(item.price)}`
      );
      return event(
        `day-${day.day}`,
        first,
        last > card.resolvedEndDate ? card.resolvedEndDate : last,
        `${city}: ${day.title} (idea)`,
        [day.summary, ...things].join("\n")
      );
    }),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export const calendarFileName = ({ destinationCity, resolvedStartDate }: ItineraryCard) =>
  `drift-${destinationCity
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()}-${resolvedStartDate}.ics`;

"use client";

import React, { useState } from "react";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { formatPriceSource } from "@/components/cardHelpers";
import { downloadFile } from "@/lib/browser/downloadFile";
import { formatThingPrice } from "@/lib/pricing/price";
import { activitiesOf, calendarFileName, tripCalendar, whenOf } from "@/lib/trip/calendar";
import { planDates } from "@/lib/trip/dates";
import type { ItineraryCard } from "@/types/travel";

/** The plan as a timetable: the date on the left, what happens on the right. */
export function TripPlan({ card, titleId }: { card: ItineraryCard; titleId: string }) {
  const [said, setSaid] = useState("");
  const { activities, dayByDay, resolvedStartDate } = card;
  const sources = new Set(activities.map((item) => formatPriceSource(item.price)));

  const addToCalendar = () => {
    try {
      downloadFile(
        new Blob([tripCalendar(card)], { type: "text/calendar;charset=utf-8" }),
        calendarFileName(card)
      );
      setSaid("Calendar file made. Open it to add the trip.");
    } catch {
      setSaid("This browser did not let Drift make the file.");
    }
  };

  return (
    <section aria-labelledby={titleId}>
      <h3 id={titleId} className="t-title-1">
        Day by day
      </h3>
      {activities.length === 0 && (
        <p className="t-footnote t-secondary">
          You switched off things to do, so none are planned.
        </p>
      )}

      <ol className="mt-2 border-b border-[var(--separator)]">
        {dayByDay.map((day) => (
          <li
            key={day.day}
            className="grid gap-x-4 gap-y-1 border-t border-[var(--separator)] py-3 min-[600px]:grid-cols-[8rem_minmax(0,1fr)]"
          >
            <p className="t-subhead font-semibold tabular-nums">
              {planDates(day, resolvedStartDate).label}
            </p>
            <div className="min-w-0">
              <h4 className="t-title-3">{day.title}</h4>
              <p className="t-body">{day.summary}</p>
              {day.neighborhoods.length > 0 && (
                <p className="t-footnote t-secondary">{day.neighborhoods.join(", ")}</p>
              )}
              {activitiesOf(day, activities).map((item) => {
                const link = item.bookingLinks[0];
                return (
                  <div key={item.id} className="mt-3 border-l-4 border-[var(--label)] pl-3">
                    <p className="t-footnote t-secondary">
                      {whenOf(item)}, {item.durationText}
                    </p>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="t-headline">{item.title}</p>
                      <p className="shrink-0 t-headline tabular-nums">
                        {formatThingPrice(item.price)}
                      </p>
                    </div>
                    <p className="t-subhead">{item.description}</p>
                    {link && (
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Look up ${item.title}`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 t-subhead font-semibold underline underline-offset-4"
                      >
                        Look it up
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      {sources.size > 0 && (
        <p className="mt-2 t-footnote t-secondary">
          Things to do: {[...sources].join("; ")}.
        </p>
      )}

      <button
        type="button"
        onClick={addToCalendar}
        className="mt-3 apple-btn apple-btn--outline w-full"
      >
        <CalendarPlus className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
        Add to calendar
      </button>
      <p role="status" className="mt-1 t-footnote t-secondary">
        {said || "All-day entries, marked as ideas. Nothing is booked."}
      </p>
    </section>
  );
}

"use client";

import React from "react";
import { getActivitiesTotal, showPrice } from "@/components/cardHelpers";
import { formatMoney, type ItineraryCard } from "@/types/travel";

/** What each saved trip is made of, all bars on the same scale and the cheapest first. */
export function TripCosts({ trips }: { trips: ItineraryCard[] }) {
  const rows = trips
    .map((card) => {
      const activities = getActivitiesTotal(card);
      const parts = [
        { label: "Flight", amount: card.flight.price.amount, text: showPrice(card.flight.price), color: "var(--cost-flight)" },
        { label: "Stay", amount: card.stay.price.amount, text: showPrice(card.stay.price), color: "var(--cost-stay)" },
        { label: "Activities", amount: activities, text: `~${formatMoney(activities, card.currency)}`, color: "var(--cost-activities)" },
      ].filter(({ amount }) => amount > 0);
      const total = parts.reduce((sum, { amount }) => sum + amount, 0);
      const mark = parts.some(({ text }) => text.startsWith("~")) ? "~" : "";
      return { card, parts, total, totalText: `${mark}${formatMoney(total, card.currency)}` };
    })
    .sort((a, b) => a.total - b.total);
  const highest = Math.max(1, ...rows.map(({ total }) => total));

  return (
    <section className="apple-card p-4" aria-label="What each trip costs">
      <h2 className="t-headline">What each trip costs</h2>
      <ul className="mt-3 space-y-4">
        {rows.map(({ card, parts, total, totalText }) => (
          <li key={card.id}>
            <p className="flex items-baseline justify-between gap-3 t-subhead font-semibold">
              <span className="truncate">{card.destinationCity}</span>
              <span className="tabular-nums">{totalText}</span>
            </p>
            <div
              className="mt-1.5 flex h-2.5 gap-0.5"
              style={{ width: `${Math.max(12, (total / highest) * 100)}%` }}
              aria-hidden="true"
            >
              {parts.map(({ label, amount, color }, index) => (
                <span
                  key={label}
                  className={index === parts.length - 1 ? "rounded-r-[4px]" : ""}
                  style={{ flexGrow: amount, flexBasis: 0, background: color }}
                />
              ))}
            </div>
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 t-caption-1 t-secondary tabular-nums">
              {parts.map(({ label, text, color }) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: color }}
                    aria-hidden="true"
                  />
                  {label} {text}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

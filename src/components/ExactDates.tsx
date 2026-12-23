"use client";

import React from "react";
import { findDateProblem, isoDateFromToday } from "@/lib/preferences/tripDates";

interface ExactDatesProps {
  startDate?: string;
  endDate?: string;
  onChange: (dates: { startDate?: string; endDate?: string }) => void;
}

export function ExactDates({ startDate, endDate, onChange }: ExactDatesProps) {
  const problem = findDateProblem(startDate, endDate);
  const today = isoDateFromToday();
  const change = (key: "startDate" | "endDate", value: string) => {
    const dates = { startDate, endDate, [key]: value || undefined };
    // A later departure moves the return along, so the trip keeps its length.
    if (key === "startDate" && value && startDate && endDate && endDate > startDate && value >= endDate) {
      const nights = Date.parse(endDate) - Date.parse(startDate);
      dates.endDate = new Date(Date.parse(value) + nights).toISOString().slice(0, 10);
    }
    onChange(dates);
  };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { key: "startDate", label: "Leave", value: startDate, min: today },
            { key: "endDate", label: "Return", value: endDate, min: startDate || today },
          ] as const
        ).map(({ key, label, value, min }) => (
          <label key={key} className="block min-w-0">
            <span className="t-footnote font-semibold block mb-1">{label}</span>
            <input
              type="date"
              min={min}
              value={value ?? ""}
              onChange={(e) => change(key, e.target.value)}
              className="w-full min-w-0 min-h-[48px] rounded-[var(--radius-sm)] px-2.5 t-subhead"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            />
          </label>
        ))}
      </div>
      {problem && (
        <p role="alert" className="t-footnote font-semibold">
          {problem}
        </p>
      )}
    </div>
  );
}

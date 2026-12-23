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
              onChange={(e) => onChange({ startDate, endDate, [key]: e.target.value || undefined })}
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

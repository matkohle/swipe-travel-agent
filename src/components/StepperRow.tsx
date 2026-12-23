"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";

interface StepperRowProps {
  title: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  /** Shown after the number, e.g. "d" for days. */
  unit?: string;
  hasDivider?: boolean;
  onChange: (value: number) => void;
}

const BUTTON_CLASS =
  "flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-sm)] transition-opacity disabled:opacity-35 cursor-pointer";
const BUTTON_STYLE = { background: "var(--fill-2)", color: "var(--label)" };

export function StepperRow({
  title,
  hint,
  value,
  min,
  max,
  unit = "",
  hasDivider = true,
  onChange,
}: StepperRowProps) {
  const name = title.toLowerCase();
  return (
    <div
      className="px-3.5 py-3 flex items-center justify-between gap-3"
      style={
        hasDivider ? { borderTop: "1px solid var(--separator)" } : undefined
      }
    >
      <div>
        <div className="t-subhead font-medium">{title}</div>
        <div className="t-caption-1 t-secondary">{hint}</div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${name}`}
          className={BUTTON_CLASS}
          style={BUTTON_STYLE}
        >
          <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        </button>
        <span
          className="w-[62px] text-center t-headline tabular-nums"
          aria-live="polite"
        >
          {value}
          {unit}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${name}`}
          className={BUTTON_CLASS}
          style={BUTTON_STYLE}
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

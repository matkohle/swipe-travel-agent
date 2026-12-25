"use client";

import React from "react";
import { Sparkles } from "lucide-react";

/** A small pill that turns on a reveal before each suggestion. */
export function RevealSwitch({
  isOn,
  isShort = false,
  onChange,
}: {
  isOn: boolean;
  /** Leaves out the word on phones, where the row has little room. */
  isShort?: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label="Play a reveal before each suggestion"
      title="Play a reveal before each suggestion"
      onClick={() => onChange(!isOn)}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full pl-3.5 pr-2 t-subhead font-medium cursor-pointer"
      style={{
        background: isOn ? "var(--accent-fill)" : "var(--segment-track)",
        color: isOn ? "#ffffff" : "var(--label)",
      }}
    >
      <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      <span className={isShort ? "max-[639px]:hidden" : ""}>Reveal</span>
      <span
        aria-hidden="true"
        className="relative ml-0.5 h-[22px] w-[38px] rounded-full transition-colors"
        style={{ background: isOn ? "rgba(255,255,255,0.35)" : "var(--switch-off)" }}
      >
        <span
          className="absolute left-[2px] top-[2px] h-[18px] w-[18px] rounded-full bg-white shadow transition-transform"
          style={{ transform: isOn ? "translateX(16px)" : "none" }}
        />
      </span>
    </button>
  );
}

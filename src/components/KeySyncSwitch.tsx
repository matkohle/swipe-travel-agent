"use client";

import React, { useId } from "react";
import { MonitorSmartphone } from "lucide-react";

export interface KeySync {
  /** False if this server cannot store keys. Null while that is not known. */
  isAvailable: boolean | null;
  isOn: boolean;
  status: "idle" | "working" | "failed" | "later" | "changed";
  onChange: (isOn: boolean) => void;
}

const STATUS_TEXT: Record<KeySync["status"], string | null> = {
  idle: null,
  working: "Saving…",
  failed: "Could not reach your account, so nothing changed there. Try again in a moment.",
  later: "Could not reach your account. Drift tries again the next time you open it.",
  changed: "Another device changed your keys, so you see those now.",
};

/** Lets a person keep their keys in their account, for all their devices. */
export function KeySyncSwitch({ sync }: { sync: KeySync }) {
  const id = useId();
  if (!sync.isAvailable) return null;
  const { isOn, status, onChange } = sync;
  const text = STATUS_TEXT[status];
  return (
    <div className="apple-card p-4 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <MonitorSmartphone
            className="h-4.5 w-4.5 shrink-0"
            style={{ color: "var(--accent-text)" }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <div>
            <div id={`${id}-label`} className="t-subhead font-semibold">
              Use my keys on all my devices
            </div>
            <p id={`${id}-text`} className="t-caption-1 t-secondary">
              {isOn
                ? "Your keys are stored encrypted in your Drift account. Switch this off to delete them there and on your other devices."
                : "Stores your keys encrypted in your Drift account. They are there wherever you sign in with this Google account."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-text`}
          disabled={status === "working"}
          onClick={() => onChange(!isOn)}
          className="relative inline-flex h-[32px] w-[52px] shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer"
          style={{ background: isOn ? "var(--green)" : "var(--fill-2)" }}
        >
          <span
            className="inline-block h-[28px] w-[28px] rounded-full bg-white shadow transition-transform"
            style={{ transform: isOn ? "translateX(20px)" : "translateX(0px)" }}
          />
        </button>
      </div>
      <p role="status" className="t-caption-1" style={{ color: "var(--orange-text)" }}>
        {text}
      </p>
    </div>
  );
}

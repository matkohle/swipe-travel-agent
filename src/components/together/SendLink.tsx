"use client";

import React, { useState } from "react";
import { Send } from "lucide-react";
import { shareLink, type ShareOutcome } from "@/lib/together/share";
import { rememberSentResult } from "@/lib/together/device";
import { encodeRound, type SharedRound } from "@/lib/together/link";

const SAID: Record<ShareOutcome, string> = {
  shared: "Sent on. You can send it again.",
  cancelled: "",
  copied: "Link copied. Paste it into a message.",
  manual: "Copy the link below and paste it into a message.",
};

export function SendLink({
  round,
  label,
  message,
}: {
  round: SharedRound;
  label: string;
  /** Goes with the link where the share menu takes text. */
  message: string;
}) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const url = () => `${window.location.origin}/together#${encodeRound(round)}`;

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={async () => {
          if (round.second) rememberSentResult(round);
          setOutcome(await shareLink(url(), message));
        }}
        className="apple-btn apple-btn--prominent w-full"
      >
        <Send className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
        {label}
      </button>
      <p role="status" className="t-footnote font-semibold">
        {outcome && SAID[outcome]}
      </p>
      {outcome === "manual" && (
        <input
          readOnly
          autoFocus
          aria-label="Link to send"
          value={url()}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full min-h-[44px] rounded-[var(--radius-sm)] px-3 t-body"
          style={{ background: "var(--fill-2)", color: "var(--label)" }}
        />
      )}
    </div>
  );
}

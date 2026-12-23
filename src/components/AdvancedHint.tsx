import React from "react";
import { Info } from "lucide-react";

/** One calm sentence where a feature needs a sign-in or a key, with the way there. */
export function AdvancedHint({
  children,
  onOpenAdvanced,
}: {
  children: React.ReactNode;
  onOpenAdvanced: () => void;
}) {
  return (
    <div className="apple-card px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Info
          className="h-4 w-4 shrink-0"
          style={{ color: "var(--accent-text)" }}
          strokeWidth={2}
          aria-hidden="true"
        />
        <span className="t-caption-1 t-secondary leading-snug">{children}</span>
      </div>
      <button
        type="button"
        onClick={onOpenAdvanced}
        aria-label="Open Profile, Advanced"
        className="apple-btn apple-btn--tinted shrink-0"
        style={{ padding: "0 14px", fontSize: "0.875rem" }}
      >
        Advanced
      </button>
    </div>
  );
}

"use client";

import React from "react";
import { Compass, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useNow } from "@/lib/browser/useNow";
import { formatAge } from "@/lib/preferences/age";

export const NOT_STORED_NOTE =
  "Your browser could not save this search. It will be gone when you close or reload Drift.";

/** "5 minutes ago", and right again whenever somebody comes back. */
export function Age({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={new Date(iso).toLocaleString("en-GB")}>
      {formatAge(iso, useNow())}
    </time>
  );
}

/** Says from when the prices are, with the button for new ones. */
export function SearchStatus({
  inputs,
  searchedAt,
  notes,
  isSearching = false,
  actionLabel = "Search again",
  onSearch,
}: {
  /** What was searched for, if the page does not say it anyway. */
  inputs?: string | false;
  searchedAt: string;
  notes: Array<string | false>;
  isSearching?: boolean;
  actionLabel?: string;
  onSearch: () => void;
}) {
  const shownNotes = isSearching ? [] : notes.filter((note) => note !== false);
  return (
    <div>
      <div
        className="flex min-h-11 items-center justify-between gap-3 rounded-full pl-4"
        style={{ background: "var(--fill-2)" }}
      >
        <p role="status" className="min-w-0 t-footnote truncate">
          {isSearching ? "Looking for new results…" : <>Prices from <Age iso={searchedAt} /></>}
        </p>
        <button
          type="button"
          onClick={onSearch}
          disabled={isSearching}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 t-footnote font-bold cursor-pointer disabled:opacity-60"
          style={{ color: "var(--accent-text)" }}
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
          )}
          {actionLabel}
        </button>
      </div>
      {(inputs || shownNotes.length > 0) && (
        <div className="space-y-0.5 px-4 pt-1.5 t-footnote">
          {inputs && <p className="t-secondary">{inputs}</p>}
          {shownNotes.map((note) => (
            <p key={note} style={{ color: "var(--orange-text)" }}>
              {note}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Instead of results, when there are none and nobody has asked for new ones yet. */
export function SearchStart({
  isInterrupted,
  inputs,
  onSearch,
  onEdit,
}: {
  isInterrupted: boolean;
  inputs: string;
  onSearch: () => void;
  onEdit: () => void;
}) {
  return (
    <section className="mx-auto max-w-[540px]">
      <div className="apple-card p-6 text-center space-y-4">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
          style={{ background: "var(--fill-2)", color: "var(--accent-text)" }}
        >
          <Compass className="h-7 w-7" strokeWidth={1.85} aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="t-title-3">
            {isInterrupted ? "Your search was interrupted" : "Ready to search"}
          </h2>
          {isInterrupted && (
            <p className="t-subhead t-secondary">Nothing was found before it stopped.</p>
          )}
          <p className="t-footnote t-secondary">{inputs}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
          <button type="button" onClick={onSearch} className="apple-btn apple-btn--prominent">
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{isInterrupted ? "Continue Search" : "Start Search"}</span>
          </button>
          <button type="button" onClick={onEdit} className="apple-btn apple-btn--tinted">
            <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Edit Inputs</span>
          </button>
        </div>
      </div>
    </section>
  );
}

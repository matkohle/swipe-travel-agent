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

/** Says from when the results are and what they belong to, with the button for new ones. */
export function SearchStatus({
  inputs,
  searchedAt,
  notes,
  isSearching = false,
  actionLabel = "Search Again",
  onSearch,
}: {
  inputs: string;
  searchedAt: string;
  notes: Array<string | false>;
  isSearching?: boolean;
  actionLabel?: string;
  onSearch: () => void;
}) {
  return (
    <div className="apple-card space-y-1.5 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="min-w-0 t-subhead font-semibold">
          {isSearching ? "Looking for new results…" : <>Searched <Age iso={searchedAt} /></>}
        </p>
        <button
          type="button"
          onClick={onSearch}
          disabled={isSearching}
          className="apple-btn apple-btn--tinted shrink-0 text-[0.9375rem] disabled:opacity-60"
          style={{ padding: "0 14px" }}
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
          <span>{actionLabel}</span>
        </button>
      </div>
      <p className="t-caption-1 t-secondary">{inputs}</p>
      {!isSearching &&
        notes.map(
          (note) =>
            note && (
              <p key={note} className="t-caption-1" style={{ color: "var(--orange-text)" }}>
                {note}
              </p>
            )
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

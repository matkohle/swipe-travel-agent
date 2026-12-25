"use client";

import React, { useId, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";

interface DeleteAccountSectionProps {
  /** Null for a visitor without an account. */
  email: string | null;
  /** Resolves to false if nothing was deleted. */
  onDelete: () => Promise<boolean>;
}

export function DeleteAccountSection({
  email,
  onDelete,
}: DeleteAccountSectionProps) {
  const headingId = useId();
  const [stage, setStage] = useState<"idle" | "confirming" | "deleting">("idle");
  const [hasFailed, setHasFailed] = useState(false);

  const handleDelete = async () => {
    setStage("deleting");
    setHasFailed(false);
    // On success the app returns to the start and this section disappears.
    if (!(await onDelete())) {
      setStage("confirming");
      setHasFailed(true);
    }
  };

  return (
    <section aria-labelledby={headingId}>
      <h3
        id={headingId}
        className="px-3 pb-1.5 t-footnote font-semibold t-secondary"
      >
        Your data
      </h3>
      <div className="apple-card p-4 space-y-3">
        {stage === "idle" ? (
          <button
            type="button"
            onClick={() => setStage("confirming")}
            className="apple-btn apple-btn--tinted w-full"
            style={{ color: "var(--red-text)" }}
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{email ? "Delete account" : "Delete my data"}</span>
          </button>
        ) : (
          <div role="group" aria-labelledby={`${headingId}-confirm`} className="space-y-3">
            <div className="space-y-1.5">
              <p
                id={`${headingId}-confirm`}
                className="t-subhead font-semibold"
                style={{ color: "var(--red-text)" }}
              >
                {email ? "Delete your Drift account?" : "Delete your data?"}
              </p>
              <p className="t-footnote t-secondary break-words">
                {email
                  ? `This signs out ${email} and permanently deletes your saved trips, taste, searches with their results, marked countries, colour mode and API keys from this browser. Keys stored in your Drift account are deleted as well.`
                  : "This permanently deletes the saved trips, taste, searches with their results, marked countries and colour mode kept in this browser. If someone also signed in here, what was saved while signed in stays in this browser."}{" "}
                You can&apos;t undo this.
              </p>
              <p className="t-footnote t-secondary">
                {email
                  ? "Your other devices lose keys from your account the next time Drift opens there. Trips and searches are only in each browser, so delete those there too."
                  : "Drift keeps no copy on its server."}
              </p>
              {email && (
              <a
                href="https://myaccount.google.com/linkedapps"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1 t-footnote font-semibold no-underline"
                style={{ color: "var(--accent-text)" }}
              >
                <span>Remove Drift from your Google account</span>
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </a>
              )}
            </div>
            {hasFailed && (
              <p
                role="alert"
                className="t-footnote font-medium"
                style={{ color: "var(--red-text)" }}
              >
                Could not reach Drift, so your data is still here. Check your
                connection, or sign in again, and try once more.
              </p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                autoFocus
                disabled={stage === "deleting"}
                onClick={() => {
                  setStage("idle");
                  setHasFailed(false);
                }}
                className="apple-btn apple-btn--tinted flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={stage === "deleting"}
                onClick={() => void handleDelete()}
                className="apple-btn apple-btn--destructive flex-1 disabled:opacity-50"
              >
                {stage === "deleting" ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

"use client";

import React, { useId, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";

interface DeleteAccountSectionProps {
  email: string;
  /** Resolves to false if nothing was deleted. */
  onDeleteAccount: () => Promise<boolean>;
}

export function DeleteAccountSection({
  email,
  onDeleteAccount,
}: DeleteAccountSectionProps) {
  const headingId = useId();
  const [stage, setStage] = useState<"idle" | "confirming" | "deleting">("idle");
  const [hasFailed, setHasFailed] = useState(false);

  const handleDelete = async () => {
    setStage("deleting");
    setHasFailed(false);
    // On success the app returns to the sign-in page and this section disappears.
    if (!(await onDeleteAccount())) {
      setStage("confirming");
      setHasFailed(true);
    }
  };

  return (
    <section aria-labelledby={headingId}>
      <h3
        id={headingId}
        className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
      >
        Account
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
            <span>Delete Account</span>
          </button>
        ) : (
          <div role="group" aria-labelledby={`${headingId}-confirm`} className="space-y-3">
            <div className="space-y-1.5">
              <p
                id={`${headingId}-confirm`}
                className="t-subhead font-semibold"
                style={{ color: "var(--red-text)" }}
              >
                Delete your Drift account?
              </p>
              <p className="t-footnote t-secondary break-words">
                This signs out {email} and permanently deletes your saved trips,
                taste profile, search settings and API keys from this browser.
                You can&apos;t undo this.
              </p>
              <p className="t-footnote t-secondary">
                Drift keeps no copy on its server. If you also use Drift on
                another device, delete your account there too.
              </p>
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
            </div>
            {hasFailed && (
              <p
                role="alert"
                className="t-footnote font-medium"
                style={{ color: "var(--red-text)" }}
              >
                Could not reach Drift, so nothing was deleted. Check your
                connection and try again.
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

import React from "react";
import { ExternalLink, KeyRound } from "lucide-react";

const STEPS = [
  "Create a free SerpApi account and copy your key.",
  "Open Keys in Drift and paste it under SerpApi.",
  "Tap Test. This checks and saves the key without using a search.",
];

/** Shown before a search, so nobody fills in the form only to learn a key is missing. */
export function FlightKeySetup({ onOpenKeys }: { onOpenKeys: () => void }) {
  return (
    <section
      aria-labelledby="flight-key-setup"
      className="rounded-[22px] p-4 space-y-3"
      style={{
        background: "var(--bg-cell)",
        border: "0.5px solid var(--separator)",
      }}
    >
      <div>
        <h2 id="flight-key-setup" className="t-headline">
          Use your own free key for real prices
        </h2>
        <p className="t-footnote t-secondary mt-1">
          Without a key, Drift shows invented demo prices. SerpApi&apos;s free
          plan includes 250 searches a month, and one comparison uses up to 14.
        </p>
      </div>
      <ol className="list-decimal pl-5 space-y-1 t-subhead">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onOpenKeys}
          className="apple-btn apple-btn--prominent text-[0.9375rem]"
          style={{ padding: "0 16px" }}
        >
          <KeyRound className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>Add My Key</span>
        </button>
        <a
          href="https://serpapi.com/manage-api-key"
          target="_blank"
          rel="noopener noreferrer"
          className="apple-btn apple-btn--tinted text-[0.9375rem] no-underline"
          style={{ padding: "0 16px" }}
        >
          <span>Get a Free Key</span>
          <ExternalLink className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

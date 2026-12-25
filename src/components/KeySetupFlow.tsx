"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ExternalLink, Lock } from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";
import { KeySyncSwitch, type KeySync } from "@/components/KeySyncSwitch";
import {
  AI_KEY_FIELDS,
  guessAiProvider,
} from "@/lib/constants/keyFields";
import type {
  KeyTestProvider,
  KeyTestResponse,
  UserApiKeys,
} from "@/types/travel";

interface KeySetupFlowProps {
  apiKeys: UserApiKeys;
  onTestApiKey: (
    provider: KeyTestProvider,
    apiKey: string
  ) => Promise<KeyTestResponse>;
  onSaveApiKeys: (next: UserApiKeys) => void;
  keySync: KeySync;
  onFinish: () => void;
}

interface KeyGuide {
  label: string;
  cost: string;
  steps: string[];
}

type PageId = "welcome" | "ai" | "done";

const GUIDES: Partial<Record<KeyTestProvider, KeyGuide>> = {
  gemini: {
    label: "Gemini",
    cost: "Has a free plan. On it, Google may use what is sent to improve its products.",
    steps: [
      "Open Google AI Studio and sign in with your Google account.",
      "Accept the terms. If you see no key yet, tap Create API key.",
      "Copy the key and paste it below.",
    ],
  },
  deepseek: {
    label: "DeepSeek",
    cost: "Not free: DeepSeek charges a balance that you top up first.",
    steps: [
      "Open DeepSeek and create an account.",
      "Top up a small balance, then create an API key.",
      "Copy the key and paste it below.",
    ],
  },
};

const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "0.5px solid var(--separator)",
};

function KeyPage({
  apiKeys,
  onTestApiKey,
  onSaveApiKeys,
  keySync,
  onNext,
}: Pick<KeySetupFlowProps, "apiKeys" | "onTestApiKey" | "onSaveApiKeys" | "keySync"> & {
  onNext: () => void;
}) {
  const fields = AI_KEY_FIELDS;
  const inputId = useId();
  const [field, setField] = useState(
    () => fields.find((option) => apiKeys[option.field]) ?? fields[0]
  );
  const [value, setValue] = useState(apiKeys[field.field] ?? "");
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guide = GUIDES[field.provider];
  const key = value.trim();

  const saveAndContinue = () => {
    onSaveApiKeys({ ...apiKeys, [field.field]: key });
    onNext();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key) {
      setError("Paste your key first, or skip this step.");
      return;
    }
    setIsChecking(true);
    setError(null);
    const result = await onTestApiKey(field.provider, key);
    setIsChecking(false);
    if (result.ok) saveAndContinue();
    else setError(result.detail);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="apple-segmented w-full" role="group" aria-label="Provider">
        {fields.map((option) => (
          <button
            key={option.provider}
            type="button"
            disabled={isChecking}
            aria-pressed={option.provider === field.provider}
            onClick={() => {
              setField(option);
              setValue(apiKeys[option.field] ?? "");
              setError(null);
            }}
            className="apple-segmented-btn flex-1"
          >
            {GUIDES[option.provider]?.label}
          </button>
        ))}
      </div>

      <div className="rounded-[22px] p-4 space-y-3" style={CELL_STYLE}>
        <p className="t-footnote t-secondary">{guide?.cost}</p>
        <ol className="list-decimal pl-5 space-y-1.5 t-subhead">
          {guide?.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <a
          href={field.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="apple-btn apple-btn--tinted w-full no-underline"
        >
          <span>Open {guide?.label}</span>
          <ExternalLink className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </a>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={inputId} className="px-1 t-subhead font-semibold block">
          Your {guide?.label} key
        </label>
        <input
          id={inputId}
          type="password"
          value={value}
          disabled={isChecking}
          onChange={(e) => {
            const next = e.target.value;
            const guess = guessAiProvider(next);
            const own = fields.find(({ provider }) => provider === guess);
            if (own) setField(own);
            setValue(next);
            setError(null);
          }}
          placeholder={field.placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className="w-full min-h-[44px] rounded-[12px] px-3.5 t-subhead outline-none"
          style={{ background: "var(--fill-2)", color: "var(--label)" }}
        />
        {error && (
          <p
            id={`${inputId}-error`}
            role="alert"
            className="px-1 t-footnote break-words"
            style={{ color: "var(--red-text)" }}
          >
            {error}
          </p>
        )}
      </div>

      <KeySyncSwitch sync={keySync} />

      <div className="space-y-1">
        <button
          type="submit"
          disabled={isChecking}
          className="apple-btn apple-btn--prominent w-full disabled:opacity-50"
        >
          {isChecking ? "Checking…" : "Check and Continue"}
        </button>
        {error && key.length >= 6 && (
          <button
            type="button"
            onClick={saveAndContinue}
            className="apple-btn apple-btn--tinted w-full"
          >
            Save Anyway
          </button>
        )}
        <button
          type="button"
          disabled={isChecking}
          onClick={onNext}
          className="apple-btn apple-btn--plain w-full"
        >
          Skip This Step
        </button>
      </div>
    </form>
  );
}

const PAGES: PageId[] = ["welcome", "ai", "done"];

/** First start: walks a new user through getting the keys Drift needs, one page at a time. */
export function KeySetupFlow({
  apiKeys,
  onTestApiKey,
  onSaveApiKeys,
  keySync,
  onFinish,
}: KeySetupFlowProps) {
  const hasAiKey = Boolean(apiKeys.geminiApiKey || apiKeys.deepseekApiKey);
  // Phones often reload the page while someone fetches a key: carry on where it matters.
  const [index, setIndex] = useState(() => (hasAiKey ? PAGES.length - 1 : 0));
  const page = PAGES[index];
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (index === 0) return;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [index]);

  const goNext = () => setIndex((i) => Math.min(i + 1, PAGES.length - 1));

  const title =
    page === "welcome"
      ? "Welcome to Drift"
      : page === "done"
        ? hasAiKey
          ? "You're all set"
          : "You can start now"
        : "Trip ideas from AI";
  const intro =
    page === "welcome"
      ? "Real flight and hotel prices work right away. For trip ideas from the whole world and the trip chat, Drift uses your own AI key. It is like a password that lets Drift use the service for you."
      : page === "done"
        ? "You can add, change or remove keys any time under Profile → Keys."
        : "With this key, Drift looks for places that fit your dates, budget and taste. You need only one of the two.";

  return (
    <main
      className="hero-mesh min-h-dvh w-full px-4"
      style={{
        backgroundColor: "var(--bg-grouped)",
        color: "var(--label)",
        paddingTop: "max(16px, env(safe-area-inset-top))",
        paddingBottom: "max(24px, env(safe-area-inset-bottom))",
      }}
    >
      <div className="mx-auto w-full max-w-[480px] space-y-5">
        <div className="flex min-h-[44px] items-center justify-between">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => setIndex((i) => i - 1)}
              className="apple-btn apple-btn--plain -ml-2"
              style={{ padding: "0 8px" }}
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : (
            <DriftLogo size="sm" />
          )}
          <span className="t-footnote t-secondary tabular-nums">
            Step {index + 1} of {PAGES.length}
          </span>
        </div>

        <header className="px-1">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="t-large-title tracking-tight outline-none"
          >
            {title}
          </h1>
          <p className="t-subhead t-secondary mt-1">{intro}</p>
        </header>

        {page === "welcome" && (
          <>
            <ul
              className="rounded-[22px] p-4 space-y-3 t-subhead"
              style={CELL_STYLE}
            >
              <li>
                <strong>Without a key:</strong> 73 places, real prices, layovers
              </li>
              <li>
                <strong>With a Gemini or DeepSeek key:</strong> places everywhere and a
                chat about your trip
              </li>
            </ul>
            <p className="px-1 flex items-start gap-2 t-footnote t-secondary">
              <Lock
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                {keySync.isAvailable
                  ? "Keys are saved in this browser. If you like, Drift also stores them encrypted for your other devices."
                  : "Keys are saved only in this browser. On another phone or computer, you add them again."}
              </span>
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={goNext}
                className="apple-btn apple-btn--prominent w-full"
              >
                Add My AI Key
              </button>
              <button
                type="button"
                onClick={onFinish}
                className="apple-btn apple-btn--plain w-full"
              >
                Skip for Now
              </button>
            </div>
          </>
        )}

        {page === "ai" && (
          <KeyPage
            apiKeys={apiKeys}
            onTestApiKey={onTestApiKey}
            onSaveApiKeys={onSaveApiKeys}
            keySync={keySync}
            onNext={goNext}
          />
        )}

        {page === "done" && (
          <>
            <ul
              className="rounded-[22px] p-4 space-y-3 t-subhead"
              style={CELL_STYLE}
            >
              {[
                { label: "Flight and hotel prices", isReady: true },
                { label: "Trip ideas from AI", isReady: hasAiKey },
              ].map(({ label, isReady }) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span>{label}</span>
                  <span
                    className="inline-flex items-center gap-1 t-footnote font-semibold"
                    style={{
                      color: isReady ? "var(--green-text)" : "var(--label-2)",
                    }}
                  >
                    {isReady && (
                      <CheckCircle2
                        className="h-4 w-4"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    )}
                    {isReady ? "Ready" : "No key yet"}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onFinish}
              className="apple-btn apple-btn--prominent w-full"
            >
              Start Using Drift
            </button>
          </>
        )}
      </div>
    </main>
  );
}

"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ExternalLink, Lock } from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";
import {
  AI_KEY_FIELDS,
  TRAVEL_KEY_FIELDS,
  type KeyFieldConfig,
} from "@/lib/constants/keyFields";
import type {
  KeyTestProvider,
  KeyTestResponse,
  UserApiKeys,
} from "@/types/travel";

interface KeySetupFlowProps {
  needsFlightKey: boolean;
  needsAiKey: boolean;
  apiKeys: UserApiKeys;
  onTestApiKey: (
    provider: KeyTestProvider,
    apiKey: string
  ) => Promise<KeyTestResponse>;
  onSaveApiKeys: (next: UserApiKeys) => void;
  onFinish: () => void;
}

interface KeyGuide {
  label: string;
  cost: string;
  steps: string[];
}

type PageId = "welcome" | "flights" | "ai" | "done";

const GUIDES: Partial<Record<KeyTestProvider, KeyGuide>> = {
  serpapi: {
    label: "SerpApi",
    cost: "Free plan: 250 searches a month. One trip search uses up to 14.",
    steps: [
      "Open SerpApi and create a free account.",
      "Copy your private API key.",
      "Come back here and paste it below.",
    ],
  },
  searchapi: {
    label: "SearchApi",
    cost: "100 free searches, no card needed. Checking the key uses one.",
    steps: [
      "Open SearchApi and create a free account.",
      "Copy your API key.",
      "Come back here and paste it below.",
    ],
  },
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

const KEY_PAGES: Record<
  "flights" | "ai",
  { title: string; intro: string; fields: KeyFieldConfig[] }
> = {
  flights: {
    title: "Real flight and hotel prices",
    intro:
      "This key lets Drift look up current prices. Without it, Drift can only show examples.",
    fields: TRAVEL_KEY_FIELDS.filter(({ provider }) => GUIDES[provider]),
  },
  ai: {
    title: "Trip ideas from AI",
    intro:
      "This key lets Drift suggest trips that fit your budget and taste. You need only one of the two.",
    fields: AI_KEY_FIELDS,
  },
};

const CELL_STYLE = {
  background: "var(--bg-cell)",
  border: "0.5px solid var(--separator)",
};

function KeyPage({
  page,
  apiKeys,
  onTestApiKey,
  onSaveApiKeys,
  onNext,
}: Pick<KeySetupFlowProps, "apiKeys" | "onTestApiKey" | "onSaveApiKeys"> & {
  page: "flights" | "ai";
  onNext: () => void;
}) {
  const { fields } = KEY_PAGES[page];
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
            setValue(e.target.value);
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

/** First start: walks a new user through getting the keys Drift needs, one page at a time. */
export function KeySetupFlow({
  needsFlightKey,
  needsAiKey,
  apiKeys,
  onTestApiKey,
  onSaveApiKeys,
  onFinish,
}: KeySetupFlowProps) {
  const pages: PageId[] = [
    "welcome",
    ...(needsFlightKey ? (["flights"] as const) : []),
    ...(needsAiKey ? (["ai"] as const) : []),
    "done",
  ];
  const ownFlightKey = Boolean(apiKeys.serpApiKey || apiKeys.searchApiKey);
  const ownAiKey = Boolean(apiKeys.geminiApiKey || apiKeys.deepseekApiKey);
  const hasFlightKey = !needsFlightKey || ownFlightKey;
  const hasAiKey = !needsAiKey || ownAiKey;
  // Phones often reload the page while the user fetches a key: resume at the first missing one.
  const [index, setIndex] = useState(() => {
    if (!ownFlightKey && !ownAiKey) return 0;
    if (!hasFlightKey) return pages.indexOf("flights");
    return pages.indexOf(hasAiKey ? "done" : "ai");
  });
  const page = pages[index];
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (index === 0) return;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [index]);

  const goNext = () => setIndex((i) => Math.min(i + 1, pages.length - 1));

  const title =
    page === "welcome"
      ? "Welcome to Drift"
      : page === "done"
        ? hasFlightKey && hasAiKey
          ? "You're all set"
          : "You can start now"
        : KEY_PAGES[page].title;
  const intro =
    page === "welcome"
      ? "Drift uses your own keys to find real prices and trip ideas. A key is like a password that lets Drift use a service for you."
      : page === "done"
        ? "You can add, change or remove keys any time under Profile → API Keys."
        : KEY_PAGES[page].intro;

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
            Step {index + 1} of {pages.length}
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
              {needsFlightKey && (
                <li>
                  <strong>Flights and hotels:</strong> a free SerpApi key
                </li>
              )}
              {needsAiKey && (
                <li>
                  <strong>Trip ideas:</strong> a Gemini key with a free plan
                </li>
              )}
            </ul>
            <p className="px-1 flex items-start gap-2 t-footnote t-secondary">
              <Lock
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                Keys are saved only in this browser. On another phone or
                computer, you add them again.
              </span>
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={goNext}
                className="apple-btn apple-btn--prominent w-full"
              >
                Set Up My Keys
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

        {(page === "flights" || page === "ai") && (
          <KeyPage
            key={page}
            page={page}
            apiKeys={apiKeys}
            onTestApiKey={onTestApiKey}
            onSaveApiKeys={onSaveApiKeys}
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
                { label: "Flight and hotel prices", isReady: hasFlightKey },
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
                    {isReady ? "Key added" : "No key, examples only"}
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

"use client";

import React, { useEffect } from "react";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { AdvancedHint } from "@/components/AdvancedHint";
import { StopoverForm } from "@/components/StopoverForm";
import { StopoverResults } from "@/components/StopoverResults";
import type { useStopoverSearch } from "@/lib/stopover/useStopoverSearch";
import type { StopoverRequest, TripBrief, UserApiKeys } from "@/types/travel";

interface StopoverViewProps {
  brief: TripBrief;
  apiKeys: UserApiKeys;
  isOfflineDemo: boolean;
  /** Nobody is signed in, or there is no key for flight prices. */
  needsSetup: boolean;
  stopover: ReturnType<typeof useStopoverSearch>;
  onRememberRequest: (request: StopoverRequest) => void;
  onOpenAdvanced: () => void;
}

export function StopoverView({
  brief,
  apiKeys,
  isOfflineDemo,
  needsSetup,
  stopover: { state, search, reset },
  onRememberRequest,
  onOpenAdvanced,
}: StopoverViewProps) {

  // The form is longer than the results, so the page would open in the middle of them.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [state.status]);

  if (state.status === "idle") {
    const useDemoPrices = isOfflineDemo || needsSetup;
    return (
      <div className="w-full max-w-[640px] space-y-5">
        {needsSetup && (
          <AdvancedHint onOpenAdvanced={onOpenAdvanced}>
            This comparison uses estimates; for live fares, add a flight key in
            Profile → Advanced.
          </AdvancedHint>
        )}
        <StopoverForm
          brief={brief}
          isDemo={useDemoPrices}
          onSubmit={(request) => {
            onRememberRequest(request);
            void search(request, useDemoPrices);
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[640px] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-title-2 font-bold">
          {state.status === "ready"
            ? `${state.result.request.origin.city} to ${state.result.request.destination.city}`
            : "Stopovers"}
        </h1>
        <button
          type="button"
          onClick={reset}
          className="apple-btn apple-btn--tinted text-[0.9375rem]"
          style={{ padding: "0 14px" }}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>{state.status === "loading" ? "Cancel" : "Edit Inputs"}</span>
        </button>
      </header>

      {state.status === "loading" && (
        <div
          role="status"
          className="rounded-[var(--radius-lg)] px-4 py-10 flex flex-col items-center gap-3 text-center"
          style={{
            background: "var(--bg-cell)",
            border: "1px solid var(--separator)",
          }}
        >
          <Loader2
            className="h-6 w-6 animate-spin motion-reduce:animate-none t-accent"
            aria-hidden="true"
          />
          <p className="t-subhead">Comparing fares and stays…</p>
          <p className="t-footnote t-secondary">This can take over a minute.</p>
        </div>
      )}

      {state.status === "failed" && (
        <div
          className="rounded-[var(--radius-lg)] p-4 space-y-3"
          style={{
            background: "var(--bg-cell)",
            border: "1px solid var(--separator)",
          }}
        >
          <p role="alert" className="t-subhead">
            {state.message}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenAdvanced}
              className="apple-btn apple-btn--prominent text-[0.9375rem]"
              style={{ padding: "0 16px" }}
            >
              Open Advanced
            </button>
            <button
              type="button"
              onClick={() => void search(state.request, true)}
              className="apple-btn apple-btn--tinted text-[0.9375rem]"
              style={{ padding: "0 16px" }}
            >
              Use Estimates
            </button>
          </div>
        </div>
      )}

      {state.status === "ready" && (
        <StopoverResults result={state.result} apiKeys={apiKeys} />
      )}
    </div>
  );
}

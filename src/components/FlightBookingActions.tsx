"use client";

import React, { useState } from "react";
import { ExternalLink, Loader2, TriangleAlert } from "lucide-react";
import { PartnerNote } from "@/components/PartnerNote";
import { outgoingLink } from "@/lib/booking/partners";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import {
  FlightBookingResponseSchema,
  formatMoney,
  type BookingLink,
  type Currency,
  type FlightBookingLookup,
  type FlightBookingRequest,
  type FlightBookingResponse,
  type UserApiKeys,
} from "@/types/travel";

interface FlightBookingActionsProps {
  apiKeys: UserApiKeys;
  currency: Currency;
  /** Present for live fares: lets us find the real seller when the user asks. */
  lookup?: FlightBookingLookup;
  /** Plain search link, always available. */
  searchLink?: BookingLink;
}

type LookupState =
  | { status: "idle" | "loading" }
  | { status: "ready"; result: FlightBookingResponse }
  | { status: "failed"; message: string };

const BUTTON_STYLE = { padding: "0 16px" };

function postEntries(postData?: string): Array<[string, string]> {
  const trimmed = postData?.trim();
  if (!trimmed) return [];
  if (!trimmed.includes("=")) return [["u", trimmed]];
  return Array.from(new URLSearchParams(trimmed).entries());
}

/** Google's booking redirect only accepts a form post, so a normal link will not work. */
function SellerForm({
  option,
  currency,
  prefix,
}: {
  option: FlightBookingRequest;
  currency: Currency;
  prefix: string;
}) {
  return (
    <form
      method="POST"
      action={option.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {postEntries(option.postData).map(([name, value], index) => (
        <input key={`${name}-${index}`} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        className="apple-btn apple-btn--prominent text-[0.9375rem]"
        style={BUTTON_STYLE}
      >
        <span>
          {prefix} {option.bookWith}
          {option.price ? ` · ${formatMoney(option.price, currency)}` : ""}
        </span>
        <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
      </button>
    </form>
  );
}

export function FlightBookingActions({
  apiKeys,
  currency,
  lookup,
  searchLink,
}: FlightBookingActionsProps) {
  const [state, setState] = useState<LookupState>({ status: "idle" });
  const isLoading = state.status === "loading";

  const findSeller = async () => {
    if (!lookup || isLoading) return;
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/flights/booking", {
        method: "POST",
        headers: buildByokHeaders(apiKeys),
        body: JSON.stringify(lookup),
      });
      const body: unknown = await response.json().catch(() => null);
      const parsed = FlightBookingResponseSchema.safeParse(body);
      if (response.ok && parsed.success) {
        setState({ status: "ready", result: parsed.data });
        return;
      }
      const message = (body as { error?: unknown } | null)?.error;
      setState({
        status: "failed",
        message:
          typeof message === "string" ? message : "Could not load booking links.",
      });
    } catch {
      setState({
        status: "failed",
        message: "Could not reach Drift. Check your connection.",
      });
    }
  };

  const outgoing = searchLink && outgoingLink(searchLink.url);
  const canLookUp = Boolean(lookup) && state.status !== "ready";

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap gap-2">
        {state.status === "ready" &&
          state.result.options.map((option, index) => (
            <SellerForm
              key={`${option.url}-${index}`}
              option={option}
              currency={currency}
              prefix={
                state.result.separateTickets
                  ? index === 0
                    ? "Outbound with"
                    : "Return with"
                  : "Book with"
              }
            />
          ))}
        {canLookUp && (
          <button
            type="button"
            onClick={findSeller}
            disabled={isLoading}
            aria-busy={isLoading}
            className="apple-btn apple-btn--prominent text-[0.9375rem] disabled:opacity-60"
            style={BUTTON_STYLE}
          >
            {isLoading && (
              <Loader2
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            <span>{isLoading ? "Finding seller…" : "Get booking link"}</span>
          </button>
        )}
        {searchLink && (
          <a
            href={outgoing?.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`apple-btn ${
              lookup ? "apple-btn--tinted" : "apple-btn--prominent"
            } text-[0.9375rem] no-underline`}
            style={BUTTON_STYLE}
          >
            <span>{searchLink.kind === "partner-search"
                ? `Search on ${searchLink.provider}`
                : searchLink.label}</span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          </a>
        )}
      </div>

      <PartnerNote partner={outgoing?.partner} />

      <div aria-live="polite">
        {state.status === "failed" && (
          <p className="t-footnote" style={{ color: "var(--red-text)" }}>
            {state.message}
          </p>
        )}
        {state.status === "ready" && state.result.separateTickets && (
          <p className="t-footnote flex items-start gap-1.5">
            <TriangleAlert
              className="h-4 w-4 shrink-0 mt-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>
              These are two separate tickets. If one flight changes, the other
              seller does not have to help you.
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

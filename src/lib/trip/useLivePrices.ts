"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import { ItineraryCardSchema, type ItineraryCard, type UserApiKeys } from "@/types/travel";

const AnswerSchema = z.object({ card: ItineraryCardSchema });

const isEstimated = (card: ItineraryCard) =>
  card.flight.price.basis === "estimate" || card.stay.price.basis === "estimate";

/** Looks up real prices once when a trip with estimates is opened. */
export function useLivePrices(
  card: ItineraryCard | null,
  apiKeys: UserApiKeys,
  isAllowed: boolean,
  onChecked: (card: ItineraryCard) => void
): "idle" | "checking" | "failed" {
  const [state, setState] = useState<{ id: string; status: "checking" | "failed" } | null>(null);
  const latest = useRef({ card, apiKeys, onChecked });
  useEffect(() => {
    latest.current = { card, apiKeys, onChecked };
  });

  // The same trip on other dates is another question.
  const id = card ? `${card.id}|${card.resolvedStartDate}|${card.resolvedEndDate}` : null;
  useEffect(() => {
    const { card: opened, apiKeys: keys } = latest.current;
    if (!id || !opened || !isAllowed || !isEstimated(opened)) return;
    const abort = new AbortController();
    void (async () => {
      await Promise.resolve();
      if (abort.signal.aborted) return;
      setState({ id, status: "checking" });
      try {
        const response = await fetch("/api/trip-prices", {
          method: "POST",
          headers: buildByokHeaders(keys),
          body: JSON.stringify({ card: opened }),
          signal: abort.signal,
        });
        const answer = AnswerSchema.safeParse(await response.json().catch(() => null));
        if (abort.signal.aborted) return;
        if (!response.ok || !answer.success) throw new Error("no prices");
        const { card: checked } = answer.data;
        const hasNothingNew =
          checked.flight.price.basis === "estimate" && checked.stay.price.basis === "estimate";
        setState(hasNothingNew ? { id, status: "failed" } : null);
        // Something may have been changed by hand while the search was running.
        const now = latest.current.card;
        if (!hasNothingNew && now === opened) latest.current.onChecked(checked);
      } catch {
        if (!abort.signal.aborted) setState({ id, status: "failed" });
      }
    })();
    return () => abort.abort();
  }, [id, isAllowed]);

  return state && state.id === id ? state.status : "idle";
}

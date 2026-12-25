"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import { findCheckedTrip, saveCheckedTrip } from "@/lib/preferences/savedSearches";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import { ItineraryCardSchema, type ItineraryCard, type UserApiKeys } from "@/types/travel";

const AnswerSchema = z.object({ card: ItineraryCardSchema });

const isEstimated = (card: ItineraryCard) =>
  card.flight.price.basis === "estimate" || card.stay.price.basis === "estimate";

/** When each price was looked up. The older one counts for the whole trip. */
const checkTimes = ({ flight, stay }: ItineraryCard) =>
  [flight.price.checkedAt, stay.price.checkedAt].filter((time) => time !== undefined);
const lastCheck = (card: ItineraryCard): string | null => checkTimes(card).sort()[0] ?? null;

/** Keeps the hotel somebody chose, if it still has a price. */
function keepHotel(checked: ItineraryCard, opened: ItineraryCard): ItineraryCard {
  const same = checked.stayOptions?.find(({ name }) => name === opened.stay.name);
  return same && same.name !== checked.stay.name ? withPickedHotel(checked, same) : checked;
}

/**
 * Looks up real prices the first time a trip with estimates is opened. After that the
 * answer is remembered in this browser, and only `checkAgain` asks once more.
 */
export function useLivePrices({
  card,
  apiKeys,
  isAllowed,
  accountEmail,
  onChecked,
}: {
  card: ItineraryCard | null;
  apiKeys: UserApiKeys;
  isAllowed: boolean;
  accountEmail?: string;
  onChecked: (card: ItineraryCard) => void;
}): {
  status: "idle" | "checking" | "failed";
  checkedAt: string | null;
  checkAgain: () => void;
} {
  const [state, setState] = useState<{ id: string; status: "checking" | "failed" } | null>(null);
  const latest = useRef({ card, apiKeys, accountEmail, onChecked });
  useEffect(() => {
    latest.current = { card, apiKeys, accountEmail, onChecked };
  });
  const abortRef = useRef<AbortController | null>(null);

  // The same trip on other dates is another question.
  const id = card ? `${card.id}|${card.resolvedStartDate}|${card.resolvedEndDate}` : null;

  const lookUp = useCallback(async (askedId: string, opened: ItineraryCard) => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setState({ id: askedId, status: "checking" });
    try {
      const response = await fetch("/api/trip-prices", {
        method: "POST",
        headers: buildByokHeaders(latest.current.apiKeys),
        body: JSON.stringify({ card: opened }),
        signal: abort.signal,
      });
      const answer = AnswerSchema.safeParse(await response.json().catch(() => null));
      if (abort.signal.aborted) return;
      if (!response.ok || !answer.success) throw new Error("no prices");
      const before = checkTimes(opened);
      if (checkTimes(answer.data.card).every((time) => before.includes(time))) {
        // Asked once is enough for a trip that already has one real price.
        saveCheckedTrip(opened, opened, latest.current.accountEmail);
        throw new Error("nothing new");
      }
      const checked = keepHotel(answer.data.card, opened);
      saveCheckedTrip(opened, checked, latest.current.accountEmail);
      setState(null);
      // Something may have been changed by hand while the search was running.
      if (latest.current.card === opened) latest.current.onChecked(checked);
    } catch {
      if (!abort.signal.aborted) setState({ id: askedId, status: "failed" });
    }
  }, []);

  useEffect(() => {
    if (!id || !isAllowed) return;
    let isOver = false;
    void (async () => {
      await Promise.resolve();
      const { card: opened, accountEmail: email } = latest.current;
      if (isOver || !opened) return;
      if (!isEstimated(opened)) return;
      const known = findCheckedTrip(opened, email);
      if (!known || checkTimes(known).length === 0) void lookUp(id, opened);
      // A trip that has real prices may have been changed by hand since.
      else if (checkTimes(opened).length === 0) latest.current.onChecked(known);
    })();
    return () => {
      isOver = true;
      abortRef.current?.abort();
    };
  }, [id, isAllowed, lookUp]);

  return {
    status: state && state.id === id ? state.status : "idle",
    checkedAt: card && lastCheck(card),
    checkAgain: () => {
      if (id && card && isAllowed) void lookUp(id, card);
    },
  };
}

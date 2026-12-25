"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Check, KeyRound, Loader2, Route, Star, Undo2 } from "lucide-react";
import { z } from "zod";
import { PlacePhoto } from "@/components/PlacePhoto";
import {
  formatTripDates,
  getStayOptions,
  getTripPrice,
  showDifference,
} from "@/components/cardHelpers";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import {
  ItineraryCardSchema,
  StaySummarySchema,
  type AIProviderChoice,
  type ItineraryCard,
  type StaySummary,
  type UserApiKeys,
} from "@/types/travel";

const AnswerSchema = z.object({
  reply: z.string(),
  card: ItineraryCardSchema.optional(),
  hotels: z.array(StaySummarySchema).default([]),
});

interface Message {
  role: "user" | "assistant";
  text: string;
  hotels?: StaySummary[];
  /** The price of the trip after a change, taken from the trip and not from the AI. */
  tripNow?: string;
  /** Written by Drift itself and never sent to the AI. */
  isLocal?: boolean;
  /** Offers the search for a stop on the way. */
  offersStop?: boolean;
}

/** What was said about a trip, and what the trip was before each change. */
export interface Conversation {
  messages: Message[];
  earlier: ItineraryCard[];
}

export const NEW_CONVERSATION: Conversation = { messages: [], earlier: [] };

/** Enough for the model to follow the conversation, without paying for all of it each time. */
const TURNS_TO_SEND = 12;
const STAYS_AT_START = 3;

/** Short on the button, clear for the AI. */
const suggestionsFor = (card: ItineraryCard): Array<{ label: string; text: string }> => [
  { label: "Cheaper hotel", text: "Find a cheaper hotel" },
  ...(card.flight.stops === 0 ? [] : [{ label: "Nonstop only", text: "Nonstop flight only" }]),
  ...(card.durationDays > 1
    ? [{ label: "One night less", text: "Make it one night shorter" }]
    : []),
  { label: "More hotels", text: "Show me more hotels to compare" },
  { label: "Weather?", text: "What is the weather like then?" },
];

/** A place to stay and what the trip would cost with it. */
function StayOption({
  card,
  stay,
  isDisabled,
  onPick,
}: {
  card: ItineraryCard;
  stay: StaySummary;
  isDisabled: boolean;
  onPick: () => void;
}) {
  const isForThisTrip =
    stay.checkIn === card.resolvedStartDate && stay.nights === card.durationDays;
  const isChosen = isForThisTrip && stay.name === card.stay.name;
  const now = getTripPrice(card);
  const then = getTripPrice({ ...card, stay });
  const difference = then.amount - now.amount;
  return (
    <button
      type="button"
      disabled={isDisabled || isChosen || !isForThisTrip}
      aria-pressed={isChosen}
      onClick={onPick}
      className="flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left enabled:cursor-pointer"
      style={{
        background: isChosen ? "var(--chosen)" : "var(--bg-grouped)",
        boxShadow: `inset 0 0 0 ${isChosen ? "2px var(--accent-fill)" : "1px var(--separator)"}`,
      }}
    >
      {stay.photos?.[0] && (
        // eslint-disable-next-line @next/next/no-img-element -- photo from the booking site
        <img
          src={stay.photos[0]}
          alt=""
          className="-ml-1 h-12 w-12 shrink-0 rounded-[12px] object-cover"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block t-subhead font-semibold line-clamp-2">{stay.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 t-footnote t-secondary tabular-nums">
          {stay.rating !== undefined && stay.rating > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Star
                className="h-3 w-3 fill-current"
                style={{ color: "var(--orange-text)" }}
                aria-hidden="true"
              />
              {stay.rating.toFixed(1)}
              {stay.ratingOutOf ? "/10" : ""}
            </span>
          )}
          <span>
            {isChosen
              ? `Trip is now ${now.label}`
              : isForThisTrip
                ? `Trip would be ${then.label}`
                : "For other dates"}
          </span>
        </span>
      </span>
      {isChosen ? (
        <Check
          className="h-5 w-5 shrink-0"
          style={{ color: "var(--accent-text)" }}
          strokeWidth={2.4}
          aria-label="Chosen"
        />
      ) : (
        isForThisTrip && (
          <span
            className="shrink-0 t-callout font-bold tabular-nums"
            style={{ color: difference < 0 ? "var(--green-text)" : "var(--label)" }}
          >
            {showDifference(difference, card.currency)}
          </span>
        )
      )}
    </button>
  );
}

const BUBBLE = "w-fit whitespace-pre-wrap rounded-[20px] px-4 py-2.5 t-subhead";

/** Ask about a trip, or change it. Hotels and flights in the answers were really looked up. */
export function TripChat({
  card,
  conversation,
  onConversation,
  apiKeys,
  provider,
  hasAiKey,
  onChangeTrip,
  onFindStop,
  onOpenKeys,
  onClose,
  isHidden = false,
}: {
  card: ItineraryCard;
  /** Kept outside, so that it is still there when the trip is opened again. */
  conversation: Conversation;
  onConversation: (update: (now: Conversation) => Conversation) => void;
  apiKeys: UserApiKeys;
  provider: AIProviderChoice;
  hasAiKey: boolean;
  onChangeTrip: (card: ItineraryCard) => void;
  /** Opens the search for a stop on the way to this place. */
  onFindStop?: () => void;
  onOpenKeys: () => void;
  /** On a phone the chat lies over the trip and can be closed. */
  onClose?: () => void;
  isHidden?: boolean;
}) {
  const id = useId();
  const { messages, earlier } = conversation;
  const [draft, setDraft] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    const list = listRef.current;
    if (messages.length > 0 && list) list.scrollTop = list.scrollHeight;
  }, [messages, isWaiting]);
  useEffect(() => {
    if (onClose && !isHidden) inputRef.current?.focus({ preventScroll: true });
  }, [isHidden, onClose]);

  const add = (...added: Message[]) =>
    onConversation((now) => ({ ...now, messages: [...now.messages, ...added] }));

  const change = (next: ItineraryCard) => {
    onConversation((now) => ({ ...now, earlier: [...now.earlier, card] }));
    onChangeTrip(next);
  };

  const undo = () => {
    const before = earlier.at(-1);
    if (!before) return;
    onConversation((now) => ({
      messages:
        now.messages.length > 0
          ? [
              ...now.messages,
              {
                role: "assistant",
                text: `Undone. Your trip is ${getTripPrice(before).label} again.`,
                isLocal: true,
              },
            ]
          : now.messages,
      earlier: now.earlier.slice(0, -1),
    }));
    onChangeTrip(before);
  };

  const ask = async (turns: Message[]) => {
    setError(null);
    setIsWaiting(true);
    abortRef.current = new AbortController();
    try {
      const response = await fetch("/api/trip-chat", {
        method: "POST",
        headers: buildByokHeaders(apiKeys),
        body: JSON.stringify({
          card,
          provider,
          turns: turns
            .filter(({ isLocal }) => !isLocal)
            .slice(-TURNS_TO_SEND)
            .map(({ role, text }) => ({ role, text })),
        }),
        signal: abortRef.current.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      const answer = AnswerSchema.safeParse(body);
      if (!response.ok || !answer.success) {
        const message = (body as { error?: unknown } | null)?.error;
        throw new Error(typeof message === "string" ? message : "That did not work.");
      }
      const { reply, card: changed, hotels } = answer.data;
      if (changed) change(changed);
      add({
        role: "assistant",
        text: reply,
        hotels,
        ...(changed ? { tripNow: getTripPrice(changed).label } : {}),
      });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "That did not work.");
    } finally {
      setIsWaiting(false);
    }
  };

  const send = (text: string) => {
    const question = text.trim();
    if (!question || isWaiting) return;
    const message: Message = { role: "user", text: question };
    add(message);
    setDraft("");
    void ask([...messages, message]);
  };

  const askForStop = () =>
    add(
      { role: "user", text: "Can I stop somewhere on the way?", isLocal: true },
      {
        role: "assistant",
        text: `Drift can look for cities between ${card.flight.originIata} and ${card.destinationCity} and shows what each adds to the flight price. You would often fly on two separate tickets.`,
        isLocal: true,
        offersStop: true,
      }
    );

  const now = getTripPrice(card);
  const before = earlier[0] && getTripPrice(earlier[0]);
  const isPriceChanged = before !== undefined && before.amount !== now.amount;
  // The chosen one first, as only a few are shown.
  const stays = [...getStayOptions(card)].sort(
    (a, b) => Number(b.name === card.stay.name) - Number(a.name === card.stay.name)
  );
  const isUnanswered = !isWaiting && messages.at(-1)?.role === "user";
  const chip =
    "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 t-subhead font-medium cursor-pointer disabled:opacity-50";
  const chipStyle = { boxShadow: "inset 0 0 0 1px var(--separator)" };

  return (
    <section
      aria-labelledby={`${id}-title`}
      hidden={isHidden}
      className={`${isHidden ? "hidden" : "flex"} h-full max-h-full min-h-0 w-full flex-col`}
      style={{ background: onClose ? "var(--bg-cell)" : undefined, color: "var(--label)" }}
    >
      <header
        className={`flex shrink-0 items-center gap-3 px-5 pt-5 pb-3 ${onClose ? "!px-4 !pt-3" : ""}`}
        style={onClose ? { borderBottom: "1px solid var(--separator)" } : undefined}
      >
        {onClose && (
          <>
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to the trip"
              className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer"
            >
              <ArrowLeft className="h-5.5 w-5.5" strokeWidth={2} aria-hidden="true" />
            </button>
            <PlacePhoto card={card} width={500} className="-ml-2 h-11 w-11 shrink-0 rounded-[12px]" />
          </>
        )}
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-title`} className="t-title-3 truncate">
            Change this trip
          </h3>
          <p className="t-footnote t-secondary truncate">
            {onClose
              ? `${card.destinationCity}, ${formatTripDates(card.resolvedStartDate, card.resolvedEndDate)}`
              : "Ask for anything, see the new price"}
          </p>
        </div>
        <p
          className={`shrink-0 text-right tabular-nums ${onClose ? "" : "flex items-baseline gap-2"}`}
        >
          {isPriceChanged && (
            <s className="block t-subhead t-secondary">
              <span className="visually-hidden">Before: </span>
              {before.label}
            </s>
          )}
          <span className="t-title-2 !font-extrabold">{now.label}</span>
        </p>
      </header>

      <div
        ref={listRef}
        aria-live="polite"
        className={`min-h-0 flex-1 space-y-2.5 overflow-y-auto pb-3 ${onClose ? "px-4 pt-4" : "px-5"}`}
      >
        {messages.length === 0 && stays.length > 1 && (
          <>
            <p className="t-footnote t-secondary">Where to stay in {card.destinationCity}</p>
            {stays.slice(0, STAYS_AT_START).map((stay) => (
              <StayOption
                key={stay.name}
                card={card}
                stay={stay}
                isDisabled={isWaiting}
                onPick={() => change(withPickedHotel(card, stay))}
              />
            ))}
          </>
        )}
        {messages.map((message, index) => (
          <div key={index} className={message.role === "user" ? "flex justify-end" : "space-y-2.5"}>
            <p
              className={`${BUBBLE} ${
                message.role === "user"
                  ? "max-w-[88%] rounded-br-[5px]"
                  : "max-w-[94%] rounded-bl-[5px]"
              }`}
              style={
                message.role === "user"
                  ? { background: "var(--accent-fill)", color: "#ffffff" }
                  : { background: "var(--fill-2)" }
              }
            >
              {message.text}
            </p>
            {message.tripNow && (
              <p
                className="w-fit rounded-full px-3 py-1 t-footnote font-semibold"
                style={{ background: "var(--bg-cell)", color: "var(--green-text)" }}
              >
                Trip is now {message.tripNow}
              </p>
            )}
            {message.hotels?.map((hotel) => (
              <StayOption
                key={hotel.name}
                card={card}
                stay={hotel}
                isDisabled={isWaiting}
                onPick={() => change(withPickedHotel(card, hotel))}
              />
            ))}
            {message.offersStop && onFindStop && (
              <button
                type="button"
                onClick={onFindStop}
                className="flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left cursor-pointer"
                style={{
                  background: "var(--bg-grouped)",
                  boxShadow: "inset 0 0 0 1px var(--separator)",
                }}
              >
                <Route
                  className="h-5 w-5 shrink-0"
                  style={{ color: "var(--accent-text)" }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block t-subhead font-semibold">Find a stop on the way</span>
                  <span className="block t-footnote t-secondary">
                    Real fares from Kiwi.com, takes about a minute
                  </span>
                </span>
              </button>
            )}
          </div>
        ))}
        {isWaiting && (
          <p className="inline-flex items-center gap-2 t-footnote t-secondary">
            <Loader2
              className="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Checking your trip…
          </p>
        )}
        {(error || isUnanswered) && (
          <p
            role="alert"
            className="flex flex-wrap items-center gap-x-3 t-footnote font-medium"
            style={{ color: "var(--red-text)" }}
          >
            {error ?? "There is no answer to this yet."}
            {isUnanswered && (
              <button
                type="button"
                onClick={() => void ask(messages)}
                className="min-h-[44px] font-semibold underline cursor-pointer"
              >
                Ask again
              </button>
            )}
          </p>
        )}
        {!hasAiKey && (
          <div className="space-y-3 rounded-[18px] p-4" style={{ background: "var(--fill-2)" }}>
            <p className="t-subhead">
              To ask for other hotels, other dates or anything about {card.destinationCity}, add your
              own Gemini or DeepSeek key.
            </p>
            <button
              type="button"
              onClick={onOpenKeys}
              className="apple-btn apple-btn--ink text-[0.9375rem]"
            >
              <KeyRound className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Add a key
            </button>
          </div>
        )}
      </div>

      <div className={`scroll-row flex shrink-0 gap-2 pb-3 pt-1 ${onClose ? "px-4" : "px-5"}`}>
        {earlier.length > 0 && (
          <button type="button" disabled={isWaiting} onClick={undo} className={chip} style={chipStyle}>
            <Undo2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Undo
          </button>
        )}
        {hasAiKey &&
          suggestionsFor(card).map(({ label, text }) => (
            <button
              key={label}
              type="button"
              disabled={isWaiting}
              onClick={() => send(text)}
              className={chip}
              style={chipStyle}
            >
              {label}
            </button>
          ))}
        {onFindStop && (
          <button
            type="button"
            disabled={isWaiting}
            onClick={askForStop}
            className={chip}
            style={chipStyle}
          >
            Stop on the way?
          </button>
        )}
      </div>

      {hasAiKey && (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
            className={`flex h-[54px] shrink-0 items-center rounded-full pl-5 pr-[5px] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[var(--accent)] ${
              onClose ? "mx-4" : "mx-5"
            }`}
            style={{ background: "var(--fill-2)" }}
          >
            <label htmlFor={`${id}-input`} className="visually-hidden">
              Your question or change
            </label>
            <input
              ref={inputRef}
              id={`${id}-input`}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={2000}
              placeholder="Ask or change something"
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent t-body outline-none placeholder:text-[var(--placeholder)]"
            />
            <button
              type="submit"
              disabled={isWaiting || !draft.trim()}
              aria-label="Send"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer disabled:cursor-default"
              style={
                onClose
                  ? { background: "var(--accent-fill)", color: "#ffffff" }
                  : { background: "var(--ink)", color: "var(--on-ink)" }
              }
            >
              <ArrowUp className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
            </button>
          </form>
          <p className={`shrink-0 pb-4 pt-2 t-caption-2 t-secondary ${onClose ? "px-6" : "px-7"}`}>
            Sent to your AI provider, whose answers can be wrong. Hotel prices come from trivago.
          </p>
        </>
      )}
    </section>
  );
}

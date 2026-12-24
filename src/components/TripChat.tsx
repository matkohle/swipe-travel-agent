"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, BedDouble, KeyRound, Loader2, MessageCircle, Star, X } from "lucide-react";
import { z } from "zod";
import { formatDateRange, showPrice } from "@/components/cardHelpers";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import {
  ItineraryCardSchema,
  StaySummarySchema,
  formatMoney,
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
  /** What the trip is now, taken from the trip itself and not from the AI. */
  tripNow?: string;
}

const SUGGESTIONS = [
  "Show me more hotels to compare",
  "Find a cheaper hotel",
  "Nonstop flight only",
  "Make it two nights shorter",
  "What is the weather like then?",
];
/** Enough for the model to follow the conversation, without paying for all of it each time. */
const TURNS_TO_SEND = 12;

const describeNow = ({ resolvedStartDate, resolvedEndDate, stay, flight }: ItineraryCard) =>
  [
    formatDateRange(resolvedStartDate, resolvedEndDate),
    `${stay.name} ${showPrice(stay.price)}`,
    `flight ${showPrice(flight.price)}`,
  ].join(" · ");

/** Ask about a trip, or change it. Hotels and flights in the answers were really looked up. */
export function TripChat({
  card,
  apiKeys,
  provider,
  hasAiKey,
  onChangeTrip,
  onPickHotel,
  onOpenKeys,
  onClose,
  isHidden = false,
}: {
  card: ItineraryCard;
  apiKeys: UserApiKeys;
  provider: AIProviderChoice;
  hasAiKey: boolean;
  onChangeTrip: (card: ItineraryCard) => void;
  onPickHotel: (hotel: StaySummary) => void;
  onOpenKeys: () => void;
  /** On a phone the chat lies over the trip and can be closed. */
  onClose?: () => void;
  /** Keeps the conversation while the chat is closed. */
  isHidden?: boolean;
}) {
  const id = useId();
  const [messages, setMessages] = useState<Message[]>([]);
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

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || isWaiting) return;
    const next: Message[] = [...messages, { role: "user", text: question }];
    setMessages(next);
    setDraft("");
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
          turns: next.slice(-TURNS_TO_SEND).map(({ role, text: said }) => ({ role, text: said })),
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
      if (changed) onChangeTrip(changed);
      setMessages([
        ...next,
        {
          role: "assistant",
          text: reply,
          hotels,
          ...(changed ? { tripNow: describeNow(changed) } : {}),
        },
      ]);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "That did not work.");
    } finally {
      setIsWaiting(false);
    }
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      hidden={isHidden}
      className={`${isHidden ? "hidden" : "flex"} h-full min-h-0 w-full flex-col`}
      style={{ background: "var(--bg-cell)" }}
    >
      <div
        className="flex min-h-[56px] shrink-0 items-center gap-2 px-4"
        style={{ borderBottom: "0.5px solid var(--separator)" }}
      >
        <MessageCircle
          className="h-4.5 w-4.5"
          style={{ color: "var(--accent-text)" }}
          strokeWidth={2}
          aria-hidden="true"
        />
        <h3 id={`${id}-title`} className="t-headline min-w-0 flex-1 truncate">
          Ask about {card.destinationCity}
        </h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to the trip"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>

      {!hasAiKey ? (
        <div className="space-y-3 p-4">
          <p className="t-subhead t-secondary">
            Compare more hotels, change the dates or ask about {card.destinationCity}.
            This uses your own Gemini or DeepSeek key.
          </p>
          <button type="button" onClick={onOpenKeys} className="apple-btn apple-btn--tinted">
            <KeyRound className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Add a key
          </button>
        </div>
      ) : (
        <>
          <div
            ref={listRef}
            aria-live="polite"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
          >
            {messages.length === 0 && (
              <p className="t-subhead t-secondary">
                Compare more hotels, take a nonstop flight, change the length or the plan, or ask
                anything about {card.destinationCity}.
              </p>
            )}
            {messages.map((message, index) => (
              <div
                key={index}
                className={message.role === "user" ? "flex justify-end" : "space-y-2"}
              >
                <p
                  className="w-fit max-w-[88%] whitespace-pre-wrap rounded-[18px] px-3.5 py-2.5 t-subhead"
                  style={
                    message.role === "user"
                      ? { background: "var(--accent-fill)", color: "#ffffff" }
                      : { background: "var(--fill-2)", color: "var(--label)" }
                  }
                >
                  {message.text}
                </p>
                {message.tripNow && (
                  <p className="px-1 t-caption-1 font-semibold" style={{ color: "var(--green-text)" }}>
                    Your trip now: {message.tripNow}
                  </p>
                )}
                {message.hotels?.map((hotel) => {
                  const isForThisTrip =
                    hotel.checkIn === card.resolvedStartDate && hotel.nights === card.durationDays;
                  const isChosen = isForThisTrip && card.stay.name === hotel.name;
                  return (
                    <div
                      key={hotel.name}
                      className="flex items-center gap-3 rounded-[14px] p-2.5"
                      style={{ background: "var(--bg-grouped)", border: "0.5px solid var(--separator)" }}
                    >
                      {hotel.photos?.[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- photo from the booking site
                        <img
                          src={hotel.photos[0]}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-[10px] object-cover"
                        />
                      ) : (
                        <span
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px]"
                          style={{ background: "var(--fill-2)", color: "var(--accent-text)" }}
                        >
                          <BedDouble className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="t-subhead font-semibold line-clamp-2">{hotel.name}</p>
                        <p className="flex flex-wrap items-center gap-x-2 t-caption-1 t-secondary tabular-nums">
                          {hotel.rating !== undefined && (
                            <span className="inline-flex items-center gap-0.5">
                              <Star
                                className="h-3 w-3 fill-current"
                                style={{ color: "var(--orange-text)" }}
                                aria-hidden="true"
                              />
                              {hotel.rating.toFixed(1)}
                              {hotel.ratingOutOf ? "/10" : ""}
                            </span>
                          )}
                          <span>
                            {formatMoney(hotel.price.amount, hotel.price.currency)} for{" "}
                            {hotel.nights} {hotel.nights === 1 ? "night" : "nights"}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isChosen || !isForThisTrip}
                        onClick={() => onPickHotel(hotel)}
                        aria-label={`Take ${hotel.name}`}
                        className="apple-btn apple-btn--tinted shrink-0 disabled:opacity-60"
                        style={{ padding: "0 12px", fontSize: "0.875rem" }}
                      >
                        {isChosen ? "Chosen" : isForThisTrip ? "Take it" : "Other dates"}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
            {isWaiting && (
              <p className="inline-flex items-center gap-2 t-footnote t-secondary">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Checking your trip…
              </p>
            )}
            {error && (
              <p role="alert" className="t-footnote font-medium" style={{ color: "var(--red-text)" }}>
                {error}
              </p>
            )}
          </div>

          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-2">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={isWaiting}
                onClick={() => void send(suggestion)}
                className="min-h-[44px] shrink-0 rounded-full px-3.5 t-footnote font-medium cursor-pointer disabled:opacity-50"
                style={{ background: "var(--fill-2)", color: "var(--label)" }}
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
            className="flex shrink-0 items-center gap-2 px-4"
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
              placeholder="e.g. a hotel closer to the beach"
              className="min-h-[44px] min-w-0 flex-1 rounded-full px-4 t-body outline-none"
              style={{ background: "var(--fill-2)", color: "var(--label)" }}
            />
            <button
              type="submit"
              disabled={isWaiting || !draft.trim()}
              aria-label="Send"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer disabled:opacity-40"
              style={{ background: "var(--accent-fill)", color: "#ffffff" }}
            >
              <ArrowUp className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
            </button>
          </form>
          <p className="shrink-0 px-4 pb-3 pt-2 t-caption-1 t-secondary">
            The trip is sent to your AI provider. Its answers can be wrong; prices on hotel
            cards come from trivago.
          </p>
        </>
      )}
    </section>
  );
}

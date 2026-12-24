/* What Swipe together reads from and writes to this browser. It never touches search or taste. */

import { z } from "zod";
import {
  hasStoredTripBrief,
  loadOnboarded,
  loadSavedTrips,
  loadTripBrief,
  removeStoredKey,
  saveSavedTrips,
} from "@/lib/preferences/storage";
import { MAX_LINK_LENGTH, encodeRound, type SharedRound } from "@/lib/together/link";
import {
  AuthSessionResponseSchema,
  CurrencySchema,
  TripKindSchema,
  type ItineraryCard,
  type TripBrief,
} from "@/types/travel";

export interface Visitor {
  /** Null without a sign-in. */
  email: string | null;
  /** Their own search, only if they made one. */
  brief: TripBrief | null;
}

export async function findVisitor(): Promise<Visitor> {
  let email: string | null = null;
  try {
    const response = await fetch("/api/auth/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const parsed = AuthSessionResponseSchema.safeParse(await response.json());
    if (parsed.success && parsed.data.authenticated) email = parsed.data.user?.email ?? null;
  } catch {
    // Without an answer this is a visitor
  }
  const hasSearch = loadOnboarded(email) && hasStoredTripBrief(email);
  return { email, brief: hasSearch ? loadTripBrief(email) : null };
}

const isSamePlace = (a: ItineraryCard, b: ItineraryCard) =>
  a.destinationIata === b.destinationIata;

export const isKept = (card: ItineraryCard, saved: ItineraryCard[]) =>
  saved.some((trip) => isSamePlace(trip, card));

/** Adds a trip to the saved ones, unless the place is there. Null if the browser refused. */
export function keepTrip(card: ItineraryCard, email: string | null): ItineraryCard[] | null {
  const saved = loadSavedTrips(email);
  if (isKept(card, saved)) return saved;
  const next = [card, ...saved];
  return saveSavedTrips(next, email) ? next : null;
}

const SENT_KEY = "drift:together-sent";
const MAX_SENT = 20;
const SentSchema = z.array(z.string().max(MAX_LINK_LENGTH));

function loadSentResults(): string[] {
  try {
    const parsed = SentSchema.safeParse(
      JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]")
    );
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** A friend who opens the result they sent themselves must not be taken for the other one. */
export function rememberSentResult(round: SharedRound): void {
  const link = encodeRound(round);
  const others = loadSentResults().filter((sent) => sent !== link);
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify([link, ...others].slice(0, MAX_SENT)));
  } catch {
    // Their own link then reads as if the other person opened it
  }
}

export const forgetSentResults = () => removeStoredKey(SENT_KEY);

export const isSentFromHere = (round: SharedRound) =>
  loadSentResults().includes(encodeRound(round));

const START_KEY = "drift:together-start";
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const StartSchema = z.object({
  startDate: DateSchema,
  endDate: DateSchema,
  tripKinds: z.array(TripKindSchema),
  origin: z
    .object({ city: z.string(), iata: z.string().length(3), currency: CurrencySchema })
    .nullable(),
});
export type TogetherStart = z.infer<typeof StartSchema>;

/** Hands a round's dates to the next page load. Nothing changes until the person says so. */
export function rememberStart(start: TogetherStart): void {
  try {
    window.sessionStorage.setItem(START_KEY, JSON.stringify(start));
  } catch {
    // Drift then opens without the dates
  }
}

export function takeStart(): TogetherStart | null {
  try {
    const raw = window.sessionStorage.getItem(START_KEY);
    window.sessionStorage.removeItem(START_KEY);
    const parsed = StartSchema.safeParse(JSON.parse(raw ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The person's search with the round's dates, to look at and confirm. */
export function suggestBrief(
  brief: TripBrief,
  { origin, ...dates }: TogetherStart,
  hasOwnSearch: boolean
): TripBrief {
  return {
    ...brief,
    ...dates,
    timeframeMode: "exact",
    // Someone new has not said where they are, unless they did during the round.
    ...(!hasOwnSearch && origin
      ? { originCity: origin.city, originIata: origin.iata, currency: origin.currency }
      : {}),
  };
}

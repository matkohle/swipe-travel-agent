import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/booking/links";
import { createQueue, createSharedCache, pause } from "@/lib/search/open/cache";
import { startRunningClock } from "@/lib/search/open/clock";
import { callOpenTool, isResting, OpenServerError } from "@/lib/search/open/mcp";
import type { Currency } from "@/types/travel";

/** Kiwi.com's own public server for assistants: https://www.kiwi.com/en/pages/mcp/ */
export const KIWI_URL = "https://mcp.kiwi.com";
const TIMEOUT_MS = 15_000;
/** Slow answers are common on busy days, and cutting them off means asking again. */
const PATIENT_TIMEOUT_MS = 30_000;
/**
 * The server lets only some requests through and answers "Something went wrong" to the
 * others within half a second. Measured on 24 and 25 December 2026: at best one answer every
 * two seconds, often one every four to seven, however often it is asked and also after a
 * rest. So Drift asks calmly, and a good result must need few answers.
 */
const TRIES = 60;
/** Wait before the next try, and between any two requests. Tests set it to nothing. */
export const retryPace = { firstMs: 450, stepMs: 60, maxMs: 900, gapMs: 500, pausedMs: 2_500 };
const PATIENCE_MS = 24_000;
const PARALLEL_SEARCHES = 4;

const SegmentSchema = z.object({
  from: z.string(),
  fromCity: z.string().optional(),
  to: z.string(),
  toCity: z.string().optional(),
  toCountry: z.string().optional(),
  departureTime: z.string(),
  arrivalTime: z.string(),
  carrierName: z.string(),
  flightNumber: z.string().optional(),
});
const LegSchema = z.object({
  departureTime: z.string(),
  arrivalTime: z.string(),
  durationSeconds: z.number(),
  stops: z.number(),
  route: z.array(z.string()),
  segments: z.array(SegmentSchema).min(1),
});
const ItinerarySchema = z.object({
  price: z.number().positive(),
  bookingUrl: z.string(),
  outbound: LegSchema,
  inbound: LegSchema.nullish(),
});
const AnswerSchema = z.object({
  itineraries: z.array(z.unknown()),
  currency: z.string().nullish(),
  error: z.string().nullish(),
});

export type KiwiLeg = z.infer<typeof LegSchema>;
export interface KiwiFlight {
  /** For all travellers together, and for both directions of a return trip. */
  price: number;
  bookingUrl: string;
  outbound: KiwiLeg;
  inbound?: KiwiLeg;
}

export interface KiwiSearch {
  /** An airport or city code, or several with commas between them. */
  from: string;
  to: string;
  /** ISO dates. */
  departure: string;
  /** Any day from `departure` to this one. */
  latestDeparture?: string;
  returnDate?: string;
  travelers: number;
  currency: Currency;
  nonstopOnly?: boolean;
  /** Only the cheapest flight to each destination, instead of the cheapest of all. */
  onePerCity?: boolean;
  /**
   * One ticket that waits this many hours on the way, at least and at most. Flights that
   * do not wait at all may come back as well.
   */
  waitHours?: [number, number];
  /** How long to keep trying, even while the server is given a rest. */
  patienceMs?: number;
  /** Goes ahead of searches that wait in line, because others depend on its answer. */
  isUrgent?: boolean;
  /** Stops trying once nobody wants the answer any more. */
  signal?: AbortSignal;
}

const cache = createSharedCache<KiwiFlight[]>();
const queue = createQueue(PARALLEL_SEARCHES);
export const clearKiwiCache = () => cache.clear();

let nextTurnAt = 0;
/** Keeps a distance between requests, whoever makes them. */
async function takeTurn(): Promise<void> {
  // Unlike the time of day, this never jumps back.
  const now = performance.now();
  const turnAt = Math.max(now, nextTurnAt);
  nextTurnAt = turnAt + retryPace.gapMs;
  if (turnAt > now) await pause(turnAt - now);
}

const toKiwiDate = (iso: string) => iso.split("-").reverse().join("/");

function readFlights(raw: unknown, currency: Currency): KiwiFlight[] {
  const answer = AnswerSchema.safeParse(raw);
  if (!answer.success || answer.data.error) {
    throw new OpenServerError("refused", "mcp.kiwi.com");
  }
  // Without the currency that was asked for, the figures mean nothing.
  if (answer.data.itineraries.length > 0 && answer.data.currency !== currency) {
    throw new OpenServerError("unreadable", "mcp.kiwi.com");
  }
  return answer.data.itineraries.flatMap((item): KiwiFlight[] => {
    const parsed = ItinerarySchema.safeParse(item);
    const bookingUrl = parsed.success && sanitizeExternalUrl(parsed.data.bookingUrl);
    if (!parsed.success || !bookingUrl) return [];
    const { price, outbound, inbound } = parsed.data;
    return [{ price, bookingUrl, outbound, ...(inbound ? { inbound } : {}) }];
  });
}

/** Flights on one ticket, cheapest first. Throws OpenServerError. */
export function searchKiwi(search: KiwiSearch): Promise<KiwiFlight[]> {
  const args = {
    flyFrom: search.from,
    flyTo: search.to,
    departureDate: toKiwiDate(search.departure),
    ...(search.latestDeparture && search.latestDeparture !== search.departure
      ? { departureDateTo: toKiwiDate(search.latestDeparture) }
      : {}),
    ...(search.returnDate ? { returnDate: toKiwiDate(search.returnDate) } : {}),
    ...(search.nonstopOnly ? { max_sector_stopovers: 0 } : {}),
    ...(search.onePerCity ? { one_for_city: true } : {}),
    ...(search.waitHours
      ? { stopover_from: search.waitHours[0], stopover_to: search.waitHours[1] }
      : {}),
    adults: search.travelers,
    currency: search.currency,
    // Connections the traveller would have to manage alone are never suggested silently.
    allow_self_transfer: false,
    sort: "price",
  };
  return cache.get(JSON.stringify(args), () =>
    queue(async () => {
      let failure: unknown;
      const reasons: string[] = [];
      const timeoutMs = search.patienceMs ? PATIENT_TIMEOUT_MS : TIMEOUT_MS;
      const patienceMs = search.patienceMs ?? PATIENCE_MS;
      const clock = startRunningClock();
      try {
        for (let attempt = 0; attempt < TRIES && clock.elapsedMs() < patienceMs; attempt += 1) {
          if (attempt > 0) {
            const { firstMs, stepMs, maxMs } = retryPace;
            await pause(Math.min(maxMs, firstMs + attempt * stepMs));
          }
          if (!isResting(KIWI_URL)) await takeTurn();
          if (search.signal?.aborted) throw new OpenServerError("stopped", "mcp.kiwi.com");
          try {
            const raw = await callOpenTool(KIWI_URL, "search-flight", args, timeoutMs);
            return readFlights(raw, search.currency).sort((a, b) => a.price - b.price);
          } catch (error) {
            if (!(error instanceof OpenServerError)) throw error;
            // A limit explains the rest that follows it, so it is what the caller hears about.
            if (!(failure instanceof OpenServerError && failure.reason === "limited")) failure = error;
            reasons.push(error.reason);
            if (error.reason === "paused") {
              // Someone looking at one price should not wait for a server that is down.
              if (!search.patienceMs) break;
              await pause(retryPace.pausedMs);
            }
          }
        }
      } finally {
        clock.stop();
      }
      const counts = [...new Set(reasons)].map(
        (reason) => `${reasons.filter((other) => other === reason).length}x ${reason}`
      );
      console.warn(`[kiwi] ${search.from}-${search.to} gave up: ${counts.join(", ")}`);
      throw failure;
    }, search.isUrgent)
  );
}

export const airlinesOf = (leg: KiwiLeg): string =>
  [...new Set(leg.segments.map((segment) => segment.carrierName))].join(" + ");

/** Waiting time at each airport on the way. */
export function layoversOf(leg: KiwiLeg): Array<{
  iata: string;
  city: string;
  country: string;
  hours: number;
  from: string;
  until: string;
}> {
  return leg.segments.slice(1).map((next, index) => {
    const before = leg.segments[index];
    // Both times are local to the same airport, so they can be compared directly.
    const ms = Date.parse(`${next.departureTime}Z`) - Date.parse(`${before.arrivalTime}Z`);
    return {
      iata: next.from,
      city: before.toCity ?? next.from,
      country: before.toCountry ?? "",
      hours: Math.round(ms / 360_000) / 10,
      from: before.arrivalTime,
      until: next.departureTime,
    };
  });
}

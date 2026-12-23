import { z } from "zod";
import { destinationByIata } from "@/data/destinations";
import { isoDateFromToday, renewPastDates } from "@/lib/preferences/tripDates";
import { TripKindSchema, type TripBrief, type TripKind } from "@/types/travel";

/*
 * A shared round lives in the part of the address after "#", which browsers never
 * send to a server: v=1&p=LISOPO…&d=20270610&n=5&k=14&a=1010…&b=0110…
 * It names places, dates, kinds of trip and yes or no, and nothing about a person.
 * `b` holds the friend's answers. A link with `b` is the way back, so whoever
 * opens it gave the answers in `a`.
 */

export const MAX_LINK_LENGTH = 200;
export const MIN_PLACES = 3;
export const MAX_PLACES = 10;
export const MAX_NIGHTS = 21;
/** A start further ahead than this is not a plan anyone made in Drift. */
const MAX_YEARS_AHEAD = 2;

export interface SharedRound {
  /** Airport codes of built-in places, in the order they are shown. */
  places: string[];
  startDate: string;
  nights: number;
  kinds: TripKind[];
  /** Yes or no for each place, from the person who started. */
  first: boolean[];
  /** The same from the friend, once they are done. */
  second?: boolean[];
}

const answers = (given: boolean[]) => given.map((yes) => (yes ? "1" : "0")).join("");

export function encodeRound(round: SharedRound): string {
  const kinds = round.kinds.map((kind) => TripKindSchema.options.indexOf(kind)).join("");
  return [
    "v=1",
    `p=${round.places.join("")}`,
    `d=${round.startDate.replaceAll("-", "")}`,
    `n=${round.nights}`,
    ...(kinds ? [`k=${kinds}`] : []),
    `a=${answers(round.first)}`,
    ...(round.second ? [`b=${answers(round.second)}`] : []),
  ].join("&");
}

const isUnique = (items: unknown[]) => new Set(items).size === items.length;

const AnswersSchema = z
  .string()
  .regex(/^[01]+$/)
  .transform((text) => [...text].map((digit) => digit === "1"));

const StartDateSchema = z
  .string()
  .regex(/^\d{8}$/)
  .transform((text) => `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`)
  .refine((date) => {
    const time = Date.parse(date);
    // Parsing rolls 30 February over into March, so compare the way back.
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) return false;
    const latest = Number(isoDateFromToday().slice(0, 4)) + MAX_YEARS_AHEAD;
    return date >= "2026-01-01" && Number(date.slice(0, 4)) <= latest;
  });

const RoundSchema = z
  .strictObject({
    v: z.literal("1"),
    p: z
      .string()
      .regex(/^(?:[A-Z]{3})+$/)
      .transform((text) => text.match(/.{3}/g)!)
      .refine(
        (places) =>
          places.length >= MIN_PLACES &&
          places.length <= MAX_PLACES &&
          isUnique(places) &&
          places.every((iata) => destinationByIata(iata))
      ),
    d: StartDateSchema,
    n: z
      .string()
      .regex(/^[1-9]\d?$/)
      .transform(Number)
      .refine((nights) => nights <= MAX_NIGHTS),
    k: z
      .string()
      .regex(/^[0-7]{1,8}$/)
      .refine((text) => isUnique([...text]))
      .transform((text) => [...text].map((index) => TripKindSchema.options[Number(index)]))
      .optional(),
    a: AnswersSchema,
    b: AnswersSchema.optional(),
  })
  .refine(({ p, a, b }) => a.length === p.length && (!b || b.length === p.length));

const KEYS = new Set(["v", "p", "d", "n", "k", "a", "b"]);

/** Reads a link's fragment. Null for anything Drift did not write. */
export function decodeRound(fragment: string): SharedRound | null {
  const text = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  if (text.length > MAX_LINK_LENGTH) return null;
  const entries = new Map<string, string>();
  for (const part of text.split("&")) {
    const [key, value, ...rest] = part.split("=");
    if (value === undefined || rest.length > 0 || !KEYS.has(key) || entries.has(key)) {
      return null;
    }
    entries.set(key, value);
  }
  const parsed = RoundSchema.safeParse(Object.fromEntries(entries));
  if (!parsed.success) return null;
  const { p, d, n, k, a, b } = parsed.data;
  return {
    places: p,
    startDate: d,
    nights: n,
    kinds: k ?? [],
    first: a,
    ...(b ? { second: b } : {}),
  };
}

type Dates = Pick<
  TripBrief,
  "timeframeMode" | "startDate" | "endDate" | "flexibleDays" | "flexibleWindow"
>;

/** The round's dates as search settings. Dates that have passed become new ones. */
export function roundDates(
  { startDate, nights }: Pick<SharedRound, "startDate" | "nights">,
  brief: TripBrief,
  today = isoDateFromToday()
): { dates: Dates; isRenewed: boolean } {
  const end = new Date(Date.parse(startDate));
  end.setUTCDate(end.getUTCDate() + nights);
  const renewed = renewPastDates(
    {
      ...brief,
      timeframeMode: "exact",
      startDate,
      endDate: end.toISOString().slice(0, 10),
      flexibleDays: Math.min(MAX_NIGHTS, Math.max(2, nights)),
    },
    today
  );
  const { timeframeMode, flexibleDays, flexibleWindow } = renewed;
  return {
    dates: {
      timeframeMode,
      startDate: renewed.startDate,
      endDate: renewed.endDate,
      flexibleDays,
      flexibleWindow,
    },
    isRenewed: timeframeMode !== "exact",
  };
}

/** Who liked what, seen by one of the two. */
export function matchAnswers<T>(places: T[], mine: boolean[], theirs: boolean[]) {
  const pick = (isMine: boolean, isTheirs: boolean) =>
    places.filter((_, index) => mine[index] === isMine && theirs[index] === isTheirs);
  return { both: pick(true, true), onlyMine: pick(true, false), onlyTheirs: pick(false, true) };
}

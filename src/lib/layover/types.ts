import { z } from "zod";
import { CurrencySchema, PlaceSchema } from "@/types/travel";

export const MAX_STOP_DAYS = 10;
export const MAX_WINDOW_DAYS = 30;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "I fly from A to B anyway. Where could I stop on the way, for how much more?" */
export const LayoverRequestSchema = z
  .object({
    origin: PlaceSchema,
    destination: PlaceSchema,
    /** The first day the person could leave and the last day to arrive. */
    earliest: z.string().regex(DAY),
    latest: z.string().regex(DAY),
    /** Longest time in the stopover city, in days. */
    maxStopDays: z.number().int().min(1).max(MAX_STOP_DAYS),
    /** A city the person would like to stop in. */
    wishedStop: PlaceSchema.optional(),
    travelers: z.number().int().min(1).max(9),
    currency: CurrencySchema,
  })
  .refine((r) => r.origin.iata !== r.destination.iata, {
    message: "Start and destination must be different.",
  })
  .refine((r) => r.latest > r.earliest, {
    message: "The last day must be after the first day.",
  })
  .refine(
    (r) =>
      (Date.parse(r.latest) - Date.parse(r.earliest)) / 86_400_000 <= MAX_WINDOW_DAYS,
    { message: `Choose a window of up to ${MAX_WINDOW_DAYS} days.` }
  );
export type LayoverRequest = z.infer<typeof LayoverRequestSchema>;

export const LayoverFlightSchema = z.object({
  from: z.string(),
  to: z.string(),
  /** Local times at each airport, without a zone. */
  departure: z.string(),
  arrival: z.string(),
  airline: z.string(),
  stops: z.number().int().min(0),
  /** Airports where this flight only connects. */
  via: z.array(z.string()),
  durationMinutes: z.number().positive(),
});
export type LayoverFlight = z.infer<typeof LayoverFlightSchema>;

export const LayoverTicketSchema = z.object({
  price: z.number().positive(),
  bookingUrl: z.string().url(),
  flights: z.array(LayoverFlightSchema).min(1),
});
export type LayoverTicket = z.infer<typeof LayoverTicketSchema>;

/** One way to make a stop: when, how long and for how much. */
export const LayoverChoiceSchema = z.object({
  /** Hours between landing in the stopover city and leaving it. */
  hours: z.number().positive(),
  tickets: z.array(LayoverTicketSchema).min(1).max(2),
  price: z.number().positive(),
  /** Compared with the cheapest way without a planned stop. Negative means cheaper. */
  extraCost: z.number(),
});
export type LayoverChoice = z.infer<typeof LayoverChoiceSchema>;

export const MAX_CHOICES = 4;

export const LayoverOptionSchema = z.object({
  stop: PlaceSchema,
  /** Different lengths of stay, the cheapest first. */
  choices: z.array(LayoverChoiceSchema).min(1).max(MAX_CHOICES),
  /** The cheapest way without a planned stop only changes planes here, for this long. */
  usualWaitHours: z.number().positive().optional(),
  /** Set if the price is from an earlier search than the rest. */
  checkedAt: z.string().optional(),
});
export type LayoverOption = z.infer<typeof LayoverOptionSchema>;

export const LayoverResponseSchema = z.object({
  request: LayoverRequestSchema,
  baseline: LayoverTicketSchema,
  options: z.array(LayoverOptionSchema),
  checkedAt: z.string(),
  /** Cities that were looked at but had no price, so that silence is not read as "too expensive". */
  unpriced: z.array(PlaceSchema),
});
export type LayoverResponse = z.infer<typeof LayoverResponseSchema>;

/** One line of the streamed answer: everything known so far, or why there is nothing. */
export const LayoverUpdateSchema = z.union([
  z.object({ result: LayoverResponseSchema, isDone: z.boolean() }),
  z.object({ error: z.string() }),
]);
export type LayoverUpdate = z.infer<typeof LayoverUpdateSchema>;

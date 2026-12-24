import { z } from "zod";
import {
  AccommodationTypeSchema,
  ClimateSchema,
  PaceSchema,
  TripKindSchema,
} from "@/types/travel";

const Month = z.number().int().min(1).max(12);
const Months = z.array(Month).min(1).max(12);
const Text = z.string().min(1);
const TimeOfDay = z.enum(["Morning", "Afternoon", "Evening"]);

const ActivityText = z.object({
  time: TimeOfDay,
  duration: Text,
  title: Text,
  about: Text,
  /** Our own idea of a typical price per person, not a quoted one. */
  eur: z.number().nonnegative(),
});

export const ActivitySchema = ActivityText.extend({
  id: Text,
  /** An evening out, for places suggested for their nightlife. */
  night: z.boolean().optional(),
  /** Only in these months. Outside them `otherwise` replaces it, or it is left out. */
  months: Months.optional(),
  otherwise: ActivityText.optional(),
});

const DayText = z.object({ title: Text, text: Text, areas: z.array(Text).min(1) });

export const DaySchema = DayText.extend({
  activities: z.array(Text).default([]),
  months: Months.optional(),
  otherwise: DayText.optional(),
}).refine((day) => !day.months === !day.otherwise, "A seasonal day needs a replacement");

export const DestinationSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    city: Text,
    country: Text,
    /** Other names people or AI models use for the place. */
    aliases: z.array(Text).default([]),
    iata: z.string().regex(/^[A-Z]{3}$/),
    /** Best first. */
    kinds: z.array(TripKindSchema).min(1),
    bestMonths: Months,
    /** Months in which the sea is usually warm enough to swim. */
    swimMonths: Months.optional(),
    /** Months in which the sea is warm but usually rough. */
    roughMonths: Months.optional(),
    climate: ClimateSchema,
    pace: PaceSchema,
    stayType: AccommodationTypeSchema,
    stayArea: Text,
    /** Our own assumption of how this place compares with others of its cost level. */
    roomFactor: z.number().min(0.6).max(1.6),
    tagline: Text,
    tags: z.array(Text).min(1).max(5),
    contrast: Text,
    downside: Text,
    activities: z.array(ActivitySchema).min(2).max(4),
    days: z.array(DaySchema).min(3).max(4),
    sources: z.array(z.url()).min(1).max(2),
  })
  .refine((d) => !d.kinds.includes("beach") || d.swimMonths, "A beach needs swim months");

export type DestinationInput = z.input<typeof DestinationSchema>;
export type Activity = z.infer<typeof ActivitySchema>;
export type Day = z.infer<typeof DaySchema>;

export const PhotoSchema = z.object({
  url: z.url(),
  /** The file's page on Wikimedia Commons, with author and licence. */
  page: z.url(),
  author: Text,
  license: z.string().regex(/^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2,})?)$/),
  licenseUrl: z.url(),
  width: z.number().int().min(1600),
  height: z.number().int().positive(),
  alt: Text,
  /** What to keep when a wide screen crops the photo: 0 is its top, 100 its bottom. */
  focus: z.number().min(0).max(100).optional(),
  /** The colour the place brings to the screen, taken from the photo. */
  color: z.string().regex(/^#[0-9A-F]{6}$/),
});
export type Photo = z.infer<typeof PhotoSchema>;

export type Destination = z.infer<typeof DestinationSchema> & {
  region: Exclude<z.infer<typeof import("@/types/travel").RegionPreferenceSchema>, "anywhere">;
  photo: Photo;
};

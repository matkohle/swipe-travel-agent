/*
 * The built-in places. Sights and districts were checked against the linked
 * pages; kinds, months, prices and downsides are our own assumptions.
 */
import { z } from "zod";
import { ASIA } from "./asia";
import { EUROPE, EUROPE_SOUTH } from "./europe";
import { LATIN_AMERICA } from "./latin-america";
import { MIDDLE_EAST_AFRICA } from "./middle-east-africa";
import { NORTH_AMERICA } from "./north-america";
import { OCEANIA } from "./oceania";
import { PHOTOS } from "./photos";
import { DestinationSchema, PhotoSchema, type Destination, type Photo } from "./schema";

export type { Destination, Photo };

const BY_REGION = [
  ["europe", [...EUROPE, ...EUROPE_SOUTH]],
  ["asia", ASIA],
  ["north-america", NORTH_AMERICA],
  ["latin-america", LATIN_AMERICA],
  ["middle-east-africa", MIDDLE_EAST_AFRICA],
  ["oceania", OCEANIA],
] as const;

const photos = z.record(z.string(), PhotoSchema).parse(PHOTOS);

export const DESTINATIONS: Destination[] = BY_REGION.flatMap(([region, entries]) =>
  entries.map((entry) => ({
    ...DestinationSchema.parse(entry),
    region,
    photo: photos[entry.slug],
  }))
);

const normalize = (name: string) =>
  name.normalize("NFD").replaceAll(/[\u0300-\u036f]/g, "").trim().toLowerCase();

const BY_IATA = new Map(DESTINATIONS.map((place) => [place.iata, place]));
const BY_NAME = new Map(
  DESTINATIONS.flatMap((place) =>
    [place.city, ...place.aliases].map((name) => [normalize(name), place] as const)
  )
);

export const destinationByIata = (iata: string) => BY_IATA.get(iata.trim().toUpperCase());

/** Also finds "Kyoto, Japan" or "Malé (MLE)". */
export const destinationByName = (city: string) =>
  BY_NAME.get(normalize(city.split(/[,(]/)[0]));

const isIn = (months: number[] | undefined, month: number) =>
  !months || months.includes(month);

/** What there is to do in a month, with out-of-season things swapped or left out. */
export function activitiesIn(place: Destination, month: number) {
  return place.activities.flatMap((activity) => {
    if (isIn(activity.months, month)) return [activity];
    const { id, night, otherwise } = activity;
    return otherwise ? [{ ...otherwise, id, night }] : [];
  });
}

export function daysIn(place: Destination, month: number) {
  return place.days.map((day) =>
    isIn(day.months, month) ? day : { ...day.otherwise!, activities: day.activities }
  );
}

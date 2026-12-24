import type { Activity, Day, DestinationInput } from "./schema";

type Time = Activity["time"];
type Season = { months: number[]; otherwise?: Activity["otherwise"] };

export const act = (
  id: string,
  time: Time,
  duration: string,
  eur: number,
  title: string,
  about: string,
  extra: Partial<Season> & { night?: boolean } = {}
) => ({ id, time, duration, eur, title, about, ...extra });

export const day = (
  title: string,
  text: string,
  areas: string[],
  activities: string[] = [],
  season: { months?: number[]; otherwise?: Day["otherwise"] } = {}
) => ({ title, text, areas, activities, ...season });

export const ALL_YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export type Entry = DestinationInput;

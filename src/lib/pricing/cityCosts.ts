/*
 * How expensive a place is, in four steps. These are our own rough
 * assumptions, not data from any source. A city overrides its country.
 */
export type CostLevel = "low" | "moderate" | "high" | "very-high";

const COUNTRIES: Record<CostLevel, string[]> = {
  low: [
    "albania", "armenia", "bolivia", "bosnia and herzegovina", "bulgaria",
    "cambodia", "colombia", "ecuador", "egypt", "ethiopia", "georgia",
    "guatemala", "india", "indonesia", "laos", "malaysia", "nepal",
    "nicaragua", "north macedonia", "peru", "philippines", "romania",
    "serbia", "sri lanka", "tanzania", "thailand", "tunisia", "turkey", "turkiye",
    "vietnam",
  ],
  moderate: [
    "argentina", "austria", "brazil", "chile", "china", "costa rica",
    "croatia", "cuba", "cyprus", "czech republic", "czechia",
    "dominican republic", "estonia", "germany", "greece", "hungary", "italy",
    "jordan", "kenya", "latvia", "lithuania", "malta", "mexico",
    "montenegro", "morocco", "panama", "poland", "portugal", "slovakia",
    "slovenia", "south africa", "mauritius", "cape verde", "fiji", "south korea", "spain", "taiwan", "uruguay",
  ],
  high: [
    "australia", "belgium", "canada", "denmark", "finland", "france",
    "ireland", "israel", "japan", "luxembourg", "netherlands", "new zealand",
    "norway", "qatar", "singapore", "sweden", "uae", "united arab emirates",
    "uk", "united kingdom", "united states", "usa",
  ],
  "very-high": ["iceland", "maldives", "monaco", "switzerland"],
};

const CITIES: Record<CostLevel, string[]> = {
  low: [],
  moderate: ["istanbul", "lyon"],
  high: [
    "barcelona", "dubrovnik", "florence", "hong kong", "milan", "munich",
    "rome", "san sebastian", "venice",
  ],
  "very-high": [
    "amsterdam", "boston", "honolulu", "london", "new york", "paris",
    "san francisco",
  ],
};

function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function indexByName(table: Record<CostLevel, string[]>): Map<string, CostLevel> {
  return new Map(
    (Object.entries(table) as Array<[CostLevel, string[]]>).flatMap(
      ([level, names]) => names.map((name) => [name, level] as const)
    )
  );
}

const LEVEL_BY_COUNTRY = indexByName(COUNTRIES);
const LEVEL_BY_CITY = indexByName(CITIES);

/** Undefined when we know neither the city nor the country. */
export function cityCostLevel(
  city: string,
  country: string
): CostLevel | undefined {
  return (
    LEVEL_BY_CITY.get(normalize(city)) ??
    LEVEL_BY_COUNTRY.get(normalize(country))
  );
}

export interface EurRange {
  lowEur: number;
  highEur: number;
}

/** The range for a place, or one spanning every level when the place is unknown. */
export function rangeForPlace(
  ranges: Record<CostLevel, EurRange>,
  city: string,
  country: string
): EurRange {
  const level = cityCostLevel(city, country);
  return level
    ? ranges[level]
    : { lowEur: ranges.low.lowEur, highEur: ranges.high.highEur };
}

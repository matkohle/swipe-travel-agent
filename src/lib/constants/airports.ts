import type { Currency, RegionPreference } from "@/types/travel";

export type ConcreteRegion = Exclude<RegionPreference, "anywhere">;

export interface AirportOption {
  city: string;
  country: string;
  iata: string;
  region: ConcreteRegion;
  defaultCurrency: Currency;
}

export const AIRPORTS: AirportOption[] = [
  // Europe
  { city: "Munich", country: "Germany", iata: "MUC", region: "europe", defaultCurrency: "EUR" },
  { city: "Berlin", country: "Germany", iata: "BER", region: "europe", defaultCurrency: "EUR" },
  { city: "Frankfurt", country: "Germany", iata: "FRA", region: "europe", defaultCurrency: "EUR" },
  { city: "Hamburg", country: "Germany", iata: "HAM", region: "europe", defaultCurrency: "EUR" },
  { city: "Zurich", country: "Switzerland", iata: "ZRH", region: "europe", defaultCurrency: "EUR" },
  { city: "Geneva", country: "Switzerland", iata: "GVA", region: "europe", defaultCurrency: "EUR" },
  { city: "Vienna", country: "Austria", iata: "VIE", region: "europe", defaultCurrency: "EUR" },
  { city: "London", country: "United Kingdom", iata: "LHR", region: "europe", defaultCurrency: "GBP" },
  { city: "Manchester", country: "United Kingdom", iata: "MAN", region: "europe", defaultCurrency: "GBP" },
  { city: "Edinburgh", country: "United Kingdom", iata: "EDI", region: "europe", defaultCurrency: "GBP" },
  { city: "Paris", country: "France", iata: "CDG", region: "europe", defaultCurrency: "EUR" },
  { city: "Nice", country: "France", iata: "NCE", region: "europe", defaultCurrency: "EUR" },
  { city: "Lyon", country: "France", iata: "LYS", region: "europe", defaultCurrency: "EUR" },
  { city: "Amsterdam", country: "Netherlands", iata: "AMS", region: "europe", defaultCurrency: "EUR" },
  { city: "Brussels", country: "Belgium", iata: "BRU", region: "europe", defaultCurrency: "EUR" },
  { city: "Madrid", country: "Spain", iata: "MAD", region: "europe", defaultCurrency: "EUR" },
  { city: "Barcelona", country: "Spain", iata: "BCN", region: "europe", defaultCurrency: "EUR" },
  { city: "San Sebastián", country: "Spain", iata: "EAS", region: "europe", defaultCurrency: "EUR" },
  { city: "Lisbon", country: "Portugal", iata: "LIS", region: "europe", defaultCurrency: "EUR" },
  { city: "Porto", country: "Portugal", iata: "OPO", region: "europe", defaultCurrency: "EUR" },
  { city: "Rome", country: "Italy", iata: "FCO", region: "europe", defaultCurrency: "EUR" },
  { city: "Milan", country: "Italy", iata: "MXP", region: "europe", defaultCurrency: "EUR" },
  { city: "Bologna", country: "Italy", iata: "BLQ", region: "europe", defaultCurrency: "EUR" },
  { city: "Copenhagen", country: "Denmark", iata: "CPH", region: "europe", defaultCurrency: "EUR" },
  { city: "Stockholm", country: "Sweden", iata: "ARN", region: "europe", defaultCurrency: "EUR" },
  { city: "Oslo", country: "Norway", iata: "OSL", region: "europe", defaultCurrency: "EUR" },
  { city: "Reykjavik", country: "Iceland", iata: "KEF", region: "europe", defaultCurrency: "EUR" },
  { city: "Dublin", country: "Ireland", iata: "DUB", region: "europe", defaultCurrency: "EUR" },
  { city: "Prague", country: "Czechia", iata: "PRG", region: "europe", defaultCurrency: "EUR" },
  { city: "Warsaw", country: "Poland", iata: "WAW", region: "europe", defaultCurrency: "EUR" },
  { city: "Athens", country: "Greece", iata: "ATH", region: "europe", defaultCurrency: "EUR" },
  { city: "Istanbul", country: "Turkey", iata: "IST", region: "europe", defaultCurrency: "EUR" },
  { city: "Ljubljana", country: "Slovenia", iata: "LJU", region: "europe", defaultCurrency: "EUR" },
  { city: "Split", country: "Croatia", iata: "SPU", region: "europe", defaultCurrency: "EUR" },

  // Asia
  { city: "Beijing", country: "China", iata: "PEK", region: "asia", defaultCurrency: "CNY" },
  { city: "Shanghai", country: "China", iata: "PVG", region: "asia", defaultCurrency: "CNY" },
  { city: "Hong Kong", country: "China", iata: "HKG", region: "asia", defaultCurrency: "USD" },
  { city: "Tokyo", country: "Japan", iata: "HND", region: "asia", defaultCurrency: "USD" },
  { city: "Osaka / Kyoto", country: "Japan", iata: "KIX", region: "asia", defaultCurrency: "USD" },
  { city: "Seoul", country: "South Korea", iata: "ICN", region: "asia", defaultCurrency: "USD" },
  { city: "Singapore", country: "Singapore", iata: "SIN", region: "asia", defaultCurrency: "USD" },
  { city: "Bangkok", country: "Thailand", iata: "BKK", region: "asia", defaultCurrency: "USD" },
  { city: "Taipei", country: "Taiwan", iata: "TPE", region: "asia", defaultCurrency: "USD" },
  { city: "Kuala Lumpur", country: "Malaysia", iata: "KUL", region: "asia", defaultCurrency: "USD" },
  { city: "Delhi", country: "India", iata: "DEL", region: "asia", defaultCurrency: "USD" },
  { city: "Bali (Denpasar)", country: "Indonesia", iata: "DPS", region: "asia", defaultCurrency: "USD" },

  // North America
  { city: "New York", country: "United States", iata: "JFK", region: "north-america", defaultCurrency: "USD" },
  { city: "San Francisco", country: "United States", iata: "SFO", region: "north-america", defaultCurrency: "USD" },
  { city: "Los Angeles", country: "United States", iata: "LAX", region: "north-america", defaultCurrency: "USD" },
  { city: "Chicago", country: "United States", iata: "ORD", region: "north-america", defaultCurrency: "USD" },
  { city: "Boston", country: "United States", iata: "BOS", region: "north-america", defaultCurrency: "USD" },
  { city: "Seattle", country: "United States", iata: "SEA", region: "north-america", defaultCurrency: "USD" },
  { city: "Miami", country: "United States", iata: "MIA", region: "north-america", defaultCurrency: "USD" },
  { city: "Toronto", country: "Canada", iata: "YYZ", region: "north-america", defaultCurrency: "USD" },
  { city: "Vancouver", country: "Canada", iata: "YVR", region: "north-america", defaultCurrency: "USD" },
  { city: "Montreal", country: "Canada", iata: "YUL", region: "north-america", defaultCurrency: "USD" },

  // Latin America
  { city: "Mexico City", country: "Mexico", iata: "MEX", region: "latin-america", defaultCurrency: "USD" },
  { city: "Oaxaca", country: "Mexico", iata: "OAX", region: "latin-america", defaultCurrency: "USD" },
  { city: "Buenos Aires", country: "Argentina", iata: "EZE", region: "latin-america", defaultCurrency: "USD" },
  { city: "Rio de Janeiro", country: "Brazil", iata: "GIG", region: "latin-america", defaultCurrency: "USD" },

  // Middle East & Africa
  { city: "Dubai", country: "UAE", iata: "DXB", region: "middle-east-africa", defaultCurrency: "USD" },
  { city: "Marrakesh", country: "Morocco", iata: "RAK", region: "middle-east-africa", defaultCurrency: "EUR" },
  { city: "Cape Town", country: "South Africa", iata: "CPT", region: "middle-east-africa", defaultCurrency: "USD" },

  // Oceania
  { city: "Sydney", country: "Australia", iata: "SYD", region: "oceania", defaultCurrency: "USD" },
  { city: "Melbourne", country: "Australia", iata: "MEL", region: "oceania", defaultCurrency: "USD" },
  { city: "Auckland", country: "New Zealand", iata: "AKL", region: "oceania", defaultCurrency: "USD" },
];

/** City names people type in German or the local language. */
const OTHER_CITY_NAMES: Record<string, string[]> = {
  MUC: ["münchen", "muenchen"],
  CGN: ["köln", "koeln"],
  VIE: ["wien"],
  ZRH: ["zürich", "zuerich"],
  GVA: ["genf", "genève"],
  MXP: ["mailand", "milano"],
  FCO: ["rom", "roma"],
  VCE: ["venedig", "venezia"],
  PRG: ["prag", "praha"],
  WAW: ["warschau", "warszawa"],
  KRK: ["krakau"],
  CPH: ["kopenhagen", "københavn"],
  LIS: ["lissabon", "lisboa"],
  BRU: ["brüssel", "bruxelles"],
  ATH: ["athen"],
  PEK: ["peking"],
};

/** True if the text is the start of the city's name, or its airport code. */
export function isCityName(airport: AirportOption, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (q.length < 3) return false;
  return [airport.city.toLowerCase(), airport.iata.toLowerCase(), ...(OTHER_CITY_NAMES[airport.iata] ?? [])].some(
    (name) => name.startsWith(q)
  );
}

export function searchAirports(query: string, limit = 8): AirportOption[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return AIRPORTS.slice(0, limit);
  }
  const scored = AIRPORTS.map((airport) => {
    const iataLower = airport.iata.toLowerCase();
    const cityLower = airport.city.toLowerCase();
    const countryLower = airport.country.toLowerCase();
    let score = 0;
    if (iataLower === q) score += 100;
    else if (iataLower.startsWith(q)) score += 70;
    if (cityLower === q) score += 90;
    else if (cityLower.startsWith(q)) score += 60;
    else if (cityLower.includes(q)) score += 35;
    if (score === 0 && isCityName(airport, q)) score += 80;
    if (countryLower.startsWith(q)) score += 30;
    else if (countryLower.includes(q)) score += 15;
    return { airport, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.airport);
}

/** Regions of airports that are not in the list above. */
const EXTRA_AIRPORT_REGIONS: Record<string, ConcreteRegion> = {
  BUD: "europe",
  KRK: "europe",
  VLC: "europe",
  BIO: "europe",
  STR: "europe",
  DUS: "europe",
  CGN: "europe",
  LGW: "europe",
  STN: "europe",
  ORY: "europe",
  MXP: "europe",
  NAP: "europe",
  VCE: "europe",
  EWR: "north-america",
  IAD: "north-america",
  ATL: "north-america",
  DEN: "north-america",
  DFW: "north-america",
  NRT: "asia",
  KHH: "asia",
  HAN: "asia",
  SGN: "asia",
  CUN: "latin-america",
  GRU: "latin-america",
  SCL: "latin-america",
  BOG: "latin-america",
  TLV: "middle-east-africa",
  CAI: "middle-east-africa",
  DOH: "middle-east-africa",
  BNE: "oceania",
  PER: "oceania",
  // Catalogue destinations
  TFS: "europe",
  LPA: "europe",
  FUE: "europe",
  FNC: "europe",
  PMI: "europe",
  HER: "europe",
  MLA: "europe",
  SVQ: "europe",
  HKT: "asia",
  CMB: "asia",
  MLE: "asia",
  MSY: "north-america",
  HNL: "north-america",
  LAS: "north-america",
  PUJ: "latin-america",
  CTG: "latin-america",
  CUZ: "latin-america",
  SJO: "latin-america",
  SID: "middle-east-africa",
  HRG: "middle-east-africa",
  ZNZ: "middle-east-africa",
  AMM: "middle-east-africa",
  MRU: "middle-east-africa",
  ZQN: "oceania",
  CNS: "oceania",
  NAN: "oceania",
};

export function regionOfAirport(iata: string): ConcreteRegion | undefined {
  const upper = iata.trim().toUpperCase();
  return (
    AIRPORTS.find((airport) => airport.iata === upper)?.region ??
    EXTRA_AIRPORT_REGIONS[upper]
  );
}

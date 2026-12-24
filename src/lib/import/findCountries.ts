import { countryCodeByName, countryName, searchCountries } from "@/data/countries";
import { AIRPORT_BY_IATA, COUNTRY_BY_CITY, WORD, plain } from "@/lib/import/airports";

export interface FoundCountry {
  code: string;
  /** What in the text it was read from, best first. */
  evidence: string[];
  /** False if it was only seen where companies and passports name a country. */
  isLikely: boolean;
}

interface Hit {
  code: string;
  evidence: string;
  kind: "airport" | "city" | "country";
}

/** Longer lines are read in pieces, so that no pattern ever runs over a huge one. */
const MAX_LINE = 2000;
const MAX_EVIDENCE = 3;
const MAX_NAME_WORDS = 6;

/** Airport codes that are also words or common short forms. They need another code beside them. */
const WORD_CODES = new Set(
  (
    "ABV ACC ACE ADB ADD AGA ALA ALC ALG ANC ARN ASP AUS BAH BEG BEY BIA BIO BOD BOG BOM BOO BRE BRI BUD BUS CAG CAI " +
    "CAN CEB CIA COK CTA DAC DAD DAR DEL DEN DOH DRS DUD DUR EIN FAO FEZ FOR FRA GLA GMP GOA GOT GRO GUA HAM HAN HEL " +
    "HER INN INV ISB ITM JAI JED KIN KUN KUT LAS LED LIL LIM LIN LOP LOS LUN MAA MAD MAH MAN MAO MBA MEL MEX MIA NAN " +
    "NAP NGO NOU OAK OKA ORD OTP PEN PER POS PSA PUS REC REP RHO RUN SAN SAW SEA SHA SID SIN SOF SSA SSH STR SUB SVG " +
    "TAO TAS TIA TLS TOS TSA TUN USH USM VAR VIE ZAD ZAG"
  ).split(" ")
);

/** Names that are also words, first names or surnames. They need a hint that a place is meant. */
const WORD_NAMES = new Set(
  (
    "america austin bergen chad charlotte cork florence georgia holland island jersey jordan male nice petra phoenix " +
    "reunion rhodes sal shannon sofia split sydney verona"
  ).split(" ")
);

const PLACE_BEFORE = /(?:^|[\s(])(?:to|from|in|via|nach|von|aus|bis)[:\s]+$|(?:->|[→>➔✈])\s*$/i;
const PLACE_AFTER = /^\s*(?:\(|(?:international |intl\.? )?airport\b|flughafen\b|(?:->|[→➔✈]))/i;
const FLIGHT_NUMBER = /\b(?:[A-Z]{2}|[A-Z]\d|\d[A-Z]) ?\d{2,4}\b/;
const FLIGHT_WORD = /\b(?:flights?|flug|flüge|depart\w{0,6}|arriv\w{0,4}|abflug|ankunft)\b/i;
const TIME = /\b\d{1,2}:\d{2}\b/;
const LINK = /^\s{0,3}(?:->|[-–—→>➔✈/]|to|nach|bis)\s{0,3}$/i;
const COMPANY =
  /\b(?:GmbH|AG|Ltd|Limited|Inc|LLC|PLC|plc|SE|Impressum)\b|\b[BN]\.V\.|\bS\.[AL]\.|\b(?:registered (?:office|in)|headquarter|VAT (?:no|number|id|reg)|USt-Id|nationality|passport|country of residence|billing address|staatsangeh|reisepass|rechnungsadresse)/i;

const isCapitalised = (word: string) => /^(?:\p{Lu}|\p{Lo})/u.test(word);

function airportHits(line: string): Hit[] {
  const codes = [...line.matchAll(/(?<![\p{L}\p{M}\d])[A-Z]{3}(?![\p{L}\p{M}\d])/gu)].map((match) => ({
    iata: match[0],
    start: match.index,
    end: match.index + 3,
    airport: AIRPORT_BY_IATA.get(match[0]),
    isWord: WORD_CODES.has(match[0]),
  }));
  if (!codes.some((code) => code.airport)) return [];

  const isOnlyCodes = /^(?:[A-Z]{3}|\bto\b|[\s\-–—→>➔✈/|])+$/.test(line);
  const hasNumber = FLIGHT_NUMBER.test(line);
  const hasFlightWord = FLIGHT_WORD.test(line);
  const isFlight = hasNumber || isOnlyCodes || hasFlightWord || TIME.test(line);
  const accepted = new Set<number>();

  codes.forEach((code, i) => {
    if (!code.airport) return;
    const isInBrackets = line[code.start - 1] === "(" && /[),\s]/.test(line[code.end] ?? "");
    const isAfterPlaceWord = PLACE_BEFORE.test(line.slice(Math.max(0, code.start - 12), code.start));
    if (!code.isWord && (isFlight || isInBrackets || isAfterPlaceWord)) accepted.add(i);

    const next = codes[i + 1];
    if (!next) return;
    const gap = line.slice(code.end, next.start);
    const isLinked = LINK.test(gap);
    if (!next.airport) {
      if (isLinked && !code.isWord) accepted.add(i);
      return;
    }
    const isBeside = /^\s{1,3}$/.test(gap);
    const isInTable = hasNumber && gap.length <= 20 && !/\p{L}/u.test(gap);
    const bothWords = code.isWord && next.isWord;
    const oneWord = code.isWord || next.isWord;
    if (
      (isLinked && (!bothWords || isFlight)) ||
      (isBeside && (!oneWord || hasNumber || isOnlyCodes || hasFlightWord)) ||
      isInTable
    ) {
      accepted.add(i).add(i + 1);
    }
  });
  // "XYZ-LIS": the unknown code comes first.
  codes.forEach((code, i) => {
    const before = codes[i - 1];
    if (!code.airport || code.isWord || !before || before.airport) return;
    if (LINK.test(line.slice(before.end, code.start))) accepted.add(i);
  });

  return [...accepted].sort((a, b) => a - b).map((i) => {
    const { iata, airport } = codes[i];
    return { code: airport!.code, evidence: `${iata}, ${airport!.city}`, kind: "airport" };
  });
}

/** Looking a name up is slow, so a word that starts no country name is only tried once. */
function createCountryLookup() {
  const canStart = new Map<string, boolean>();
  return (firstWord: string, name: string) => {
    let isPossible = canStart.get(firstWord);
    if (isPossible === undefined) {
      isPossible = firstWord.length > 1 && searchCountries(firstWord).length > 0;
      canStart.set(firstWord, isPossible);
    }
    if (!isPossible) return undefined;
    // "US" and "us" are too common, and short forms are only meant in capitals.
    if (name.length < 3 && name !== "UK") return undefined;
    if (name.length === 3 && name !== name.toUpperCase()) return undefined;
    return countryCodeByName(name);
  };
}

/** An airline, a bank or a word that only looks like the place. */
function isSomethingElse(line: string, name: string, start: number, end: number): boolean {
  const before = line.slice(Math.max(0, start - 12), start);
  const after = line.slice(end, end + 30);
  if (/\b(?:air|bank of) $/i.test(before) || /^ (?:airlines?|airways|air)\b/i.test(after)) return true;
  if (name === "emirates") return true;
  if (!WORD_NAMES.has(name)) return false;
  if (PLACE_AFTER.test(after)) return false;
  if (/^ \p{Lu}/u.test(after)) return true;
  const isLastPart = /,\s*$/.test(before) && /^\s*(?:$|[,.;)])/.test(after);
  return !isLastPart && !PLACE_BEFORE.test(before);
}

function snippet(line: string, start: number, end: number): string {
  const from = Math.max(0, start - 30);
  const to = Math.min(line.length, end + 15);
  const text = line.slice(from, to).replaceAll(/\s+/g, " ").trim();
  return `${from > 0 ? "…" : ""}${text}${to < line.length ? "…" : ""}`;
}

function nameHits(line: string, lookUp: ReturnType<typeof createCountryLookup>): Hit[] {
  const words = [...line.matchAll(WORD)].map((match) => ({
    text: match[0],
    plain: plain(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }));
  const hits: Hit[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!isCapitalised(words[i].text)) continue;
    let last = i;
    while (
      last + 1 < words.length &&
      last - i + 1 < MAX_NAME_WORDS &&
      /^[\s\-–'’.&]{1,3}$/.test(line.slice(words[last].end, words[last + 1].start))
    ) {
      last++;
    }
    for (; last >= i; last--) {
      const { start } = words[i];
      const { end } = words[last];
      const raw = line.slice(start, end);
      const name = words.slice(i, last + 1).map((word) => word.plain).join(" ");
      const country = lookUp(words[i].plain, raw);
      const code = country ?? COUNTRY_BY_CITY.get(name);
      if (!code) continue;
      if (!isSomethingElse(line, name, start, end)) {
        hits.push(
          country
            ? { code, evidence: snippet(line, start, end), kind: "country" }
            : { code, evidence: raw, kind: "city" }
        );
      }
      i = last;
      break;
    }
  }
  return hits;
}

/** Links, addresses and time zones name places nobody travelled to. */
const withoutAddresses = (line: string) =>
  line
    .replaceAll(/<[^<>]{0,500}>/g, " ")
    .replaceAll(/\bhttps?:\/\/\S+/gi, " ")
    .replaceAll(/[^\s@]{1,64}@[^\s@]+/g, " ")
    .replaceAll(/\b(?:Africa|America|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/\w+/g, " ");

function* linesOf(text: string) {
  for (const line of text.split(/\r\n|\r|\n/)) {
    for (let at = 0; at === 0 || at < line.length; at += MAX_LINE) {
      yield withoutAddresses(line.slice(at, at + MAX_LINE));
    }
  }
}

/** The countries a text names, by airport, city or country. All of them are only proposals. */
export function findCountries(text: string): FoundCountry[] {
  const lookUp = createCountryLookup();
  const found = new Map<string, { hits: Map<string, Hit>; isLikely: boolean }>();
  /** A company's address often follows on the lines below its name. */
  let companyLines = 0;

  for (const line of linesOf(text)) {
    if (COMPANY.test(line)) companyLines = 3;
    else if (!line.trim()) companyLines = 0;

    const flights = airportHits(line);
    let hits = [...flights, ...nameHits(line, lookUp)];
    // "Atlanta, Georgia"
    if (hits.some((hit) => hit.code === "US")) {
      hits = hits.filter((hit) => hit.code !== "GE" || hit.kind !== "country");
    }
    for (const hit of hits) {
      const entry = found.get(hit.code) ?? { hits: new Map<string, Hit>(), isLikely: false };
      if (hit.kind === "airport" || companyLines === 0) entry.isLikely = true;
      const key = hit.evidence.toLowerCase();
      if (!entry.hits.has(key) && entry.hits.size < 50) entry.hits.set(key, hit);
      found.set(hit.code, entry);
    }
    if (companyLines > 0) companyLines--;
  }

  return [...found]
    .map(([code, { hits, isLikely }]) => {
      const all = [...hits.values()];
      const airports = all.filter((hit) => hit.kind === "airport").map((hit) => hit.evidence);
      const cities = all
        .filter((hit) => hit.kind === "city")
        .map((hit) => hit.evidence)
        .filter((city) => !airports.some((airport) => plain(airport.slice(5)) === plain(city)));
      const places = [...airports, ...cities];
      const evidence = places.length > 0 ? places : all.slice(0, 1).map((hit) => hit.evidence);
      return { code, evidence: evidence.slice(0, MAX_EVIDENCE), isLikely };
    })
    .sort(
      (a, b) =>
        Number(b.isLikely) - Number(a.isLikely) ||
        countryName(a.code).localeCompare(countryName(b.code), "en")
    );
}

/*
 * The ISO 3166-1 countries and territories, plus XK (Kosovo), which is not in
 * that standard but in common use. Names come from Intl.DisplayNames. The list
 * is about where someone has travelled and takes no side on statehood.
 */
const codes = (list: string) => list.split(" ");

export const COUNTRY_REGIONS = [
  {
    name: "Europe",
    codes: codes(
      "AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK"
    ),
  },
  {
    name: "Asia",
    codes: codes(
      "AF AM AZ BD BN BT CN GE HK ID IN JP KG KH KP KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN"
    ),
  },
  { name: "North America", codes: codes("BM CA GL PM US") },
  {
    name: "Latin America & Caribbean",
    codes: codes(
      "AG AI AR AW BB BL BO BQ BR BS BZ CL CO CR CU CW DM DO EC FK GD GF GP GT GY HN HT JM KN KY LC MF MQ MS MX NI PA PE PR PY SR SV SX TC TT UY VC VE VG VI"
    ),
  },
  {
    name: "Middle East & Africa",
    codes: codes(
      "AE AO BF BH BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW IL IQ IR JO KE KM KW LB LR LS LY MA MG ML MR MU MW MZ NA NE NG OM PS QA RE RW SA SC SD SH SL SN SO SS ST SY SZ TD TG TN TZ UG YE YT ZA ZM ZW"
    ),
  },
  {
    name: "Oceania",
    codes: codes(
      "AS AU CC CK CX FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS"
    ),
  },
  { name: "Antarctica & remote islands", codes: codes("AQ BV GS HM IO TF") },
];

export const COUNTRY_CODES: string[] = COUNTRY_REGIONS.flatMap((region) => region.codes);

const KNOWN = new Set(COUNTRY_CODES);
export const isCountryCode = (code: string) => KNOWN.has(code);

const ENGLISH = new Intl.DisplayNames(["en"], { type: "region" });
const SHORT = new Intl.DisplayNames(["en"], { type: "region", style: "short" });
const GERMAN = new Intl.DisplayNames(["de"], { type: "region" });

/** Without the second claim or name that the standard ones carry. */
const OWN_NAMES: Record<string, string> = {
  FK: "Falkland Islands",
  HK: "Hong Kong",
  MO: "Macao",
};

export const countryName = (code: string): string =>
  OWN_NAMES[code] ?? ENGLISH.of(code) ?? code;

/** Other names people and AI models use. */
const ALIASES: Record<string, string[]> = {
  AE: ["UAE", "Emirates"],
  AG: ["Antigua"],
  BA: ["Bosnia"],
  CD: ["DRC", "DR Congo", "Democratic Republic of the Congo"],
  CG: ["Republic of the Congo"],
  CI: ["Ivory Coast"],
  CV: ["Cape Verde", "Cabo Verde"],
  CZ: ["Czech Republic"],
  GB: ["UK", "Great Britain", "Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  KN: ["St Kitts"],
  KP: ["North Korea"],
  KR: ["South Korea", "Korea"],
  LC: ["St Lucia"],
  MK: ["Macedonia"],
  MM: ["Burma", "Myanmar"],
  NL: ["Holland", "The Netherlands"],
  PF: ["Tahiti"],
  RU: ["Russian Federation"],
  SZ: ["Swaziland"],
  TL: ["East Timor"],
  TR: ["Turkey", "Türkiye"],
  TT: ["Trinidad", "Tobago"],
  US: ["USA", "United States of America", "America"],
  VA: ["Vatican"],
  VC: ["St Vincent"],
  VN: ["Viet Nam"],
};

/** Ignores case, accents and punctuation, and reads "St." as "Saint". */
const normalize = (name: string) =>
  name
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim()
    .replaceAll(/\bst\b/g, "saint")
    .replace(/^the /, "");

const TERMS = COUNTRY_CODES.map((code) => ({
  code,
  name: countryName(code),
  terms: [
    ...new Set(
      [countryName(code), ENGLISH.of(code), SHORT.of(code), GERMAN.of(code), ...(ALIASES[code] ?? [])]
        .filter((term): term is string => Boolean(term))
        .map(normalize)
    ),
  ],
}));

const BY_NAME = new Map(TERMS.flatMap(({ code, terms }) => terms.map((term) => [term, code])));

/** The code for a country written out in English or German. Also reads "Bali, Indonesia". */
export function countryCodeByName(name: string): string | undefined {
  return (
    BY_NAME.get(normalize(name)) ?? BY_NAME.get(normalize(name.split(/[,(/]/)[0]))
  );
}

/** Best matches first: the exact name or code, then the start of a name or word. */
export function searchCountries(query: string): string[] {
  const wanted = normalize(query);
  if (!wanted) return [];
  const rank = ({ code, terms }: (typeof TERMS)[number]) => {
    if (terms.includes(wanted) || code.toLowerCase() === wanted) return 0;
    if (terms.some((term) => term.startsWith(wanted))) return 1;
    if (terms.some((term) => term.includes(` ${wanted}`))) return 2;
    return wanted.length > 2 && terms.some((term) => term.includes(wanted)) ? 3 : null;
  };
  return TERMS.flatMap((country) => {
    const found = rank(country);
    return found === null ? [] : [{ ...country, found }];
  })
    .sort((a, b) => a.found - b.found || a.name.localeCompare(b.name, "en"))
    .map((country) => country.code);
}

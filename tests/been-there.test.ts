import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import {
  COUNTRY_CODES,
  countryCodeByName,
  countryName,
  searchCountries,
} from "@/data/countries";
import { DESTINATIONS } from "@/data/destinations";
import { buildItineraryPrompt, filterValidUniqueItineraries } from "@/lib/ai/prompts";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { fitNames } from "@/lib/poster/travelPoster";
import { countryCodeOfTrip, leaveOutCountries } from "@/lib/preferences/beenThere";
import {
  DEFAULT_TRIP_BRIEF,
  deleteUserData,
  getScopedStorageKey,
  loadBeenThere,
  saveBeenThere,
} from "@/lib/preferences/storage";
import { findVisitorData, moveVisitorDataToAccount } from "@/lib/preferences/visitorData";
import {
  GenerateItinerariesRequestSchema,
  type ItineraryCard,
  type TripBrief,
} from "@/types/travel";

const ANNA = "anna@example.test";

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        get length() {
          return stored.size;
        },
        key: (index: number) => [...stored.keys()][index] ?? null,
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
        removeItem: (key: string) => stored.delete(key),
      },
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

const brief: TripBrief = {
  ...DEFAULT_TRIP_BRIEF,
  timeframeMode: "exact",
  startDate: "2027-06-10",
  endDate: "2027-06-15",
};
const search = (excludeCountries: string[], count = 100, changes: Partial<TripBrief> = {}) =>
  generateOfflineBatch({
    brief: { ...brief, ...changes },
    excludeDestinations: [],
    excludeCountries,
    count,
    batchIndex: 0,
  });
const codesOf = (cards: ItineraryCard[]) => cards.map(countryCodeOfTrip);
const aiCard = (city: string, country: string, iata = "ZZZ"): ItineraryCard => ({
  ...search([], 1).itineraries[0],
  id: city,
  destinationCity: city,
  destinationCountry: country,
  destinationIata: iata,
});

const allCatalogueCodes = [
  ...new Set(
    DESTINATIONS.map((place) =>
      countryCodeOfTrip({
        destinationCity: place.city,
        destinationCountry: place.country,
        destinationIata: place.iata,
      })!
    )
  ),
];
/** 30 countries with the five that hold most of the catalogue. */
const THIRTY = [
  ..."IT ES FR DE GB".split(" "),
  ...allCatalogueCodes.filter((code) => !["IT", "ES", "FR", "DE", "GB"].includes(code)).slice(0, 25),
];

describe("the list of countries and territories", () => {
  test("holds the 249 of ISO 3166-1 and Kosovo, each once and with a name", () => {
    assert.equal(COUNTRY_CODES.length, 250);
    assert.equal(new Set(COUNTRY_CODES).size, 250);
    for (const code of COUNTRY_CODES) {
      assert.notEqual(countryName(code), code, code);
    }
  });

  test("knows the country of every catalogue place", () => {
    for (const place of DESTINATIONS) {
      assert.ok(countryCodeByName(place.country), `${place.city}: ${place.country}`);
    }
  });

  test("is found by common other names and by German ones", () => {
    const wanted: Record<string, string> = {
      USA: "US",
      "united states": "US",
      UK: "GB",
      england: "GB",
      Holland: "NL",
      "Türkei": "TR",
      turkei: "TR",
      Turkey: "TR",
      "Czech Republic": "CZ",
      Tschechien: "CZ",
      Deutschland: "DE",
      "Österreich": "AT",
      "Ivory Coast": "CI",
      "St. Lucia": "LC",
      "Trinidad and Tobago": "TT",
      "hong kong": "HK",
      Kosovo: "XK",
      de: "DE",
    };
    for (const [query, code] of Object.entries(wanted)) {
      assert.equal(searchCountries(query)[0], code, query);
    }
    assert.deepEqual(searchCountries("  "), []);
    assert.deepEqual(searchCountries("Atlantis"), []);
  });
});

describe("only new places", () => {
  test("a city that is its own entry counts as that entry", () => {
    const hongKong = aiCard("Hong Kong", "China", "HKG");
    assert.deepEqual(leaveOutCountries([hongKong], ["HK"]), []);
    assert.deepEqual(leaveOutCountries([hongKong], ["CN"]), [hongKong]);
  });

  test("AI cards are matched by their free text, and unknown names are kept", () => {
    const cards = [
      aiCard("Austin", "USA"),
      aiCard("Utrecht", "The Netherlands"),
      aiCard("Bari", "Italia", "FCO"),
      aiCard("Nowhere", "Atlantis"),
    ];
    const kept = leaveOutCountries(cards, ["US", "NL", "IT"]);
    assert.deepEqual(kept.map((card) => card.destinationCity), ["Nowhere"]);
    const request = GenerateItinerariesRequestSchema.parse({
      brief,
      excludeCountries: ["US", "NL", "IT"],
    });
    assert.deepEqual(filterValidUniqueItineraries(cards, request), kept);
  });

  test("the request only takes known codes, and the prompt names them", () => {
    for (const excludeCountries of [["Italy"], ["ZZ"], Array(251).fill("IT")]) {
      const parsed = GenerateItinerariesRequestSchema.safeParse({ brief, excludeCountries });
      assert.equal(parsed.success, false);
    }
    const request = GenerateItinerariesRequestSchema.parse({ brief, excludeCountries: ["IT", "HK"] });
    const { userPrompt } = buildItineraryPrompt(request, {
      startDate: brief.startDate!,
      endDate: brief.endDate!,
      durationDays: 5,
    });
    assert.match(userPrompt, /Excluded Countries[^\n]*: Italy, Hong Kong\n/);
  });

  test("30 marked countries still give a deck with only new places", () => {
    assert.equal(THIRTY.length, 30);
    for (const changes of [{}, { totalBudget: 900 }, { preferredRegion: "europe" as const }]) {
      for (const count of [4, 100]) {
        const { itineraries } = search(THIRTY, count, changes);
        assert.ok(itineraries.length >= 4, `${itineraries.length}`);
        for (const code of codesOf(itineraries)) assert.ok(!THIRTY.includes(code!), code);
      }
    }
  });

  test("the surprise card is new too", () => {
    const { itineraries } = search(["IT", "ES", "FR"], 4);
    const wildcard = itineraries.find((card) => card.isWildcard);
    assert.ok(wildcard);
    assert.ok(!["IT", "ES", "FR"].includes(countryCodeOfTrip(wildcard)!));
  });

  test("says so when every place in the wished region has been visited", () => {
    const europe = DESTINATIONS.filter((place) => place.region === "europe");
    const visited = [...new Set(europe.map((place) => countryCodeByName(place.country)!))];
    const { notice } = search(visited, 4, { preferredRegion: "europe" });
    assert.match(notice ?? "", /Every built-in place in Europe is in a country you have been to/);
  });

  test("with everything marked nothing is left", () => {
    assert.deepEqual(search(COUNTRY_CODES).itineraries, []);
  });

  test("with the switch off, marked countries stay", () => {
    assert.ok(codesOf(search([]).itineraries).includes("IT"));
  });
});

describe("storing the list", () => {
  const key = getScopedStorageKey("beenThere");

  test("has its own slot for the visitor and for each account", () => {
    assert.equal(key, "drift:been-there:v1");
    assert.equal(
      getScopedStorageKey("beenThere", ANNA),
      "drift:u:anna%40example.test:been-there:v1"
    );
    saveBeenThere({ countries: ["IT"], onlyNew: true });
    assert.deepEqual(loadBeenThere(), { countries: ["IT"], onlyNew: true });
    assert.deepEqual(loadBeenThere(ANNA), { countries: [], onlyNew: false });
  });

  test("ignores broken data", () => {
    for (const broken of ["{", "[]", '{"countries":"IT","onlyNew":true}']) {
      stored.set(key, broken);
      assert.deepEqual(loadBeenThere(), { countries: [], onlyNew: false });
    }
    stored.set(key, '{"countries":["IT","nonsense",7,"IT"],"onlyNew":true}');
    assert.deepEqual(loadBeenThere(), { countries: ["IT"], onlyNew: true });
  });

  test("goes away with the rest of a person's data", () => {
    saveBeenThere({ countries: ["IT"], onlyNew: true });
    saveBeenThere({ countries: ["FR"], onlyNew: false }, ANNA);
    deleteUserData(ANNA);
    assert.equal(stored.has(getScopedStorageKey("beenThere", ANNA)), false);
    assert.equal(stored.has(key), true);
    deleteUserData(null);
    assert.equal(stored.size, 0);
  });

  test("moves into an account when asked, and the account's switch wins", () => {
    saveBeenThere({ countries: ["IT", "FR"], onlyNew: true });
    assert.deepEqual(findVisitorData(ANNA), { tripCount: 0, hasCountries: true });
    saveBeenThere({ countries: ["FR", "JP"], onlyNew: false }, ANNA);
    assert.equal(moveVisitorDataToAccount(ANNA), true);
    assert.deepEqual(loadBeenThere(ANNA), { countries: ["FR", "JP", "IT"], onlyNew: false });
    assert.equal(stored.has(key), false);
  });

  test("the visitor's switch counts for an account without its own", () => {
    saveBeenThere({ countries: ["IT"], onlyNew: true });
    moveVisitorDataToAccount(ANNA);
    assert.deepEqual(loadBeenThere(ANNA), { countries: ["IT"], onlyNew: true });
  });
});

describe("the image", () => {
  // Every letter half as wide as the type is high.
  const measure = (text: string, size: number) => (text.length * size) / 2;
  const names = COUNTRY_CODES.map(countryName);

  test("lists few names large and many smaller", () => {
    const few = fitNames(["Italy", "Japan"], measure);
    assert.deepEqual(few.lines, ["Italy, Japan"]);
    assert.ok(fitNames(names.slice(0, 40), measure).size < few.size);
  });

  test("ends a list that is too long in how many are left", () => {
    const { size, lines } = fitNames(names, measure);
    const last = lines.join(" ").match(/, and (\d+) more$/);
    assert.ok(last);
    assert.equal(lines.join(" ").split(", ").length - 1 + Number(last[1]), names.length);
    assert.ok(lines.length * size * 1.36 <= 560);
  });
});

import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { DESTINATIONS } from "@/data/destinations";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import {
  DEFAULT_TRIP_BRIEF,
  createInitialTasteProfile,
  getScopedStorageKey,
  loadSavedTrips,
} from "@/lib/preferences/storage";
import {
  forgetSentResults,
  isKept,
  isSentFromHere,
  keepTrip,
  rememberSentResult,
  rememberStart,
  suggestBrief,
  takeStart,
} from "@/lib/together/device";
import {
  MAX_LINK_LENGTH,
  decodeRound,
  encodeRound,
  matchAnswers,
  roundDates,
  type SharedRound,
} from "@/lib/together/link";
import { newRound, pickRoundPlaces, sharedPlaces, togetherBrief } from "@/lib/together/places";
import { ItineraryCardSchema, TripKindSchema, type TripBrief } from "@/types/travel";

const PLACES = DESTINATIONS.slice(0, 10).map((place) => place.iata);
const yesNo = (text: string) => [...text].map((digit) => digit === "1");
const round: SharedRound = {
  places: PLACES,
  startDate: "2027-06-10",
  nights: 5,
  kinds: ["beach", "food"],
  first: yesNo("1100110010"),
};
const reply: SharedRound = { ...round, second: yesNo("1010101010") };
const PARIS = { city: "Paris", iata: "CDG", currency: "EUR" as const };

describe("a shared link", () => {
  test("comes back as it was sent, in both directions", () => {
    assert.deepEqual(decodeRound(encodeRound(round)), round);
    assert.deepEqual(decodeRound(`#${encodeRound(reply)}`), reply);
    const plain = { ...round, kinds: [] };
    assert.deepEqual(decodeRound(encodeRound(plain)), plain);
  });

  test("stays short with everything in it", () => {
    const longest = { ...reply, nights: 21, kinds: [...TripKindSchema.options] };
    assert.ok(encodeRound(longest).length < MAX_LINK_LENGTH);
  });

  test("can name every built-in place", () => {
    const iatas = DESTINATIONS.map((place) => place.iata);
    assert.equal(new Set(iatas).size, iatas.length);
    for (let start = 0; start < iatas.length; start += 7) {
      const places = [...iatas.slice(start), ...iatas.slice(0, start)].slice(0, 3);
      const sent = { ...round, places, first: [true, false, true] };
      assert.deepEqual(decodeRound(encodeRound(sent)), sent);
    }
  });

  test("keeps its meaning when kinds are added later", () => {
    const start = ["city", "beach", "party", "culture", "food", "nature", "shopping", "relaxing"];
    assert.deepEqual(TripKindSchema.options.slice(0, start.length), start);
  });

  const good = encodeRound(round);
  const change = (key: string, value: string) =>
    good.replace(new RegExp(`(^|&)${key}=[^&]*`), `$1${key}=${value}`);
  const rejected: Record<string, string> = {
    empty: "",
    "too long": `${good}&x=${"1".repeat(MAX_LINK_LENGTH)}`,
    "bad encoding": good.replaceAll("&", "%26"),
    "not a link at all": "v=1&&&",
    "a value with a second equals sign": change("n", "5=5"),
    "an unknown key": `${good}&name=Ana`,
    "a repeated key": `${good}&n=5`,
    "a __proto__ key": `${good}&__proto__=1`,
    "a constructor key": `${good}&constructor=1`,
    "another version": change("v", "2"),
    "an unknown place": change("p", `${PLACES.slice(1).join("")}ZZZ`),
    "a place twice": change("p", `${PLACES.slice(1).join("")}${PLACES[1]}`),
    "two places": encodeRound({ ...round, places: PLACES.slice(0, 2), first: [true, true] }),
    "eleven places": encodeRound({
      ...round,
      places: DESTINATIONS.slice(0, 11).map((place) => place.iata),
      first: Array(11).fill(true),
    }),
    "too few answers": change("a", "110011001"),
    "too many answers": change("a", "11001100101"),
    "answers that are not yes or no": change("a", "1100110012"),
    "a reply of another length": `${good}&b=101`,
    "a day that does not exist": change("d", "20270230"),
    "a date long ago": change("d", "20200101"),
    "a date far ahead": change("d", "29990101"),
    "no nights": change("n", "0"),
    "too many nights": change("n", "22"),
    "an unknown kind": `${good.replace("k=14", "k=9")}`,
    "a kind twice": `${good.replace("k=14", "k=11")}`,
  };
  for (const [name, fragment] of Object.entries(rejected)) {
    test(`is turned down: ${name}`, () => {
      assert.notEqual(fragment, good);
      assert.equal(decodeRound(fragment), null);
    });
  }

  test("carries nothing about the person", () => {
    const brief: TripBrief = {
      ...DEFAULT_TRIP_BRIEF,
      originCity: "Reykjavik",
      originIata: "KEF",
      totalBudget: 4321,
      travelers: 7,
      tripKinds: ["city"],
    };
    const taste = { ...createInitialTasteProfile(), excludedDestinations: ["private@example.test"] };
    const { places } = pickRoundPlaces({ brief, savedTrips: [], taste, excludeCountries: ["FR"] });
    const link = encodeRound(newRound(places, brief, places.map(() => true)));
    assert.doesNotMatch(link, /Reykjavik|KEF|4321|example|@|FR&/i);
    assert.deepEqual(
      link.split("&").map((part) => part.split("=")[0]),
      ["v", "p", "d", "n", "k", "a"]
    );
  });
});

test("matches read the same from both sides", () => {
  const places = ["a", "b", "c", "d"];
  const first = yesNo("1100");
  const second = yesNo("1010");
  assert.deepEqual(matchAnswers(places, first, second), {
    both: ["a"],
    onlyMine: ["b"],
    onlyTheirs: ["c"],
  });
  assert.deepEqual(matchAnswers(places, second, first), {
    both: ["a"],
    onlyMine: ["c"],
    onlyTheirs: ["b"],
  });
});

describe("dates", () => {
  test("in the future are kept", () => {
    const { dates, isRenewed } = roundDates(round, DEFAULT_TRIP_BRIEF, "2027-01-01");
    assert.equal(isRenewed, false);
    assert.deepEqual([dates.startDate, dates.endDate], ["2027-06-10", "2027-06-15"]);
  });

  test("that have passed become new ones of the same length", () => {
    const { dates, isRenewed } = roundDates(round, DEFAULT_TRIP_BRIEF, "2027-07-01");
    assert.equal(isRenewed, true);
    assert.equal(dates.timeframeMode, "flexible");
    assert.equal(dates.flexibleDays, 5);
    assert.equal(dates.startDate, undefined);
  });

  test("that have passed are never priced", () => {
    const old = { ...round, startDate: "2026-02-01" };
    const { dates } = roundDates(old, DEFAULT_TRIP_BRIEF);
    const today = new Date().toISOString().slice(0, 10);
    for (const { card } of sharedPlaces(PLACES, togetherBrief(dates, PARIS))) {
      assert.ok(card.flight.departureDate >= today);
    }
  });
});

describe("the shared deck", () => {
  const search = togetherBrief(roundDates(round, DEFAULT_TRIP_BRIEF).dates, PARIS);

  test("shows the places in the order of the link, priced for two", () => {
    const places = sharedPlaces([...PLACES].reverse(), search);
    assert.deepEqual(places.map((place) => place.card.destinationIata), [...PLACES].reverse());
    assert.ok(places.every((place) => place.card.travelers === 2));
    for (const { card, hasFlight } of places) {
      assert.equal(hasFlight, card.destinationIata !== "CDG");
      if (hasFlight) assert.ok(ItineraryCardSchema.safeParse(card).success);
    }
  });

  test("has no flight and names no city until someone gives one", () => {
    for (const place of sharedPlaces(PLACES, togetherBrief({}, null))) {
      assert.equal(place.hasFlight, false);
      assert.ok(place.stayOnly);
      assert.doesNotMatch(
        [place.reason, place.card.honestTradeOff, place.card.dayByDay[0].title].join(" "),
        /Munich|about a day|On the way/
      );
    }
  });

  test("has ten places, saved ones of this search first", () => {
    const brief = togetherBrief(search, PARIS);
    const all = generateOfflineBatch({ brief, excludeDestinations: [], count: 100, batchIndex: 0 });
    const saved = all.itineraries.at(-1)!;
    const live = { ...saved, id: "live", destinationIata: "ZZZ" };
    const picked = pickRoundPlaces({
      brief,
      savedTrips: [saved, live],
      taste: createInitialTasteProfile(),
      excludeCountries: [],
    });
    assert.equal(picked.places.length, 10);
    assert.equal(new Set(picked.places).size, 10);
    assert.equal(picked.places[0], saved.destinationIata);
    assert.equal(picked.isSavedLeftOut, true);
    assert.ok(!picked.places.includes("CDG"));
  });
});

describe("what a visitor keeps", () => {
  const stored = new Map<string, string>();
  const session = new Map<string, string>();
  const storage = (map: Map<string, string>) => ({
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  });
  beforeEach(() => {
    stored.clear();
    session.clear();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: storage(stored), sessionStorage: storage(session) },
    });
  });
  const [{ card }, { card: other }] = sharedPlaces(PLACES, togetherBrief({}, PARIS));

  test("is only the trip they save, in their own saved trips", () => {
    assert.ok(keepTrip(card, null));
    assert.ok(keepTrip(card, null));
    assert.ok(keepTrip(other, "anna@example.test"));
    assert.equal(loadSavedTrips().length, 1);
    assert.ok(isKept(card, loadSavedTrips()));
    assert.deepEqual([...stored.keys()].sort(), [
      getScopedStorageKey("saved"),
      getScopedStorageKey("saved", "anna@example.test"),
    ].sort());
  });

  test("dates handed to the start of Drift are read once", () => {
    const start = { startDate: "2027-06-10", endDate: "2027-06-15", tripKinds: [], origin: PARIS };
    rememberStart(start);
    assert.deepEqual(takeStart(), start);
    assert.equal(takeStart(), null);
  });

  test("a person with their own search keeps their city", () => {
    const start = { startDate: "2027-06-10", endDate: "2027-06-15", tripKinds: [], origin: PARIS };
    assert.equal(suggestBrief(DEFAULT_TRIP_BRIEF, start, true).originIata, "MUC");
    assert.equal(suggestBrief(DEFAULT_TRIP_BRIEF, start, false).originIata, "CDG");
  });

  test("a result sent from here is known here, and only that one", () => {
    assert.equal(isSentFromHere(reply), false);
    rememberSentResult(reply);
    assert.equal(isSentFromHere(reply), true);
    assert.equal(isSentFromHere({ ...reply, second: yesNo("0000000000") }), false);
    forgetSentResults();
    assert.equal(stored.size, 0);
    stored.set("drift:together-sent", "{broken");
    assert.equal(isSentFromHere(reply), false);
  });
});

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { mergeLayovers } from "@/lib/layover/mergeLayovers";
import type { LayoverOption, LayoverRequest, LayoverResponse } from "@/lib/layover/types";
import { formatAge } from "@/lib/preferences/age";
import {
  findCheckedTrip,
  loadFeed,
  loadLayover,
  loadSearch,
  loadView,
  saveCheckedTrip,
  saveFeed,
  saveLayover,
  saveSearch,
  saveView,
  searchInputsKey,
  type SavedSearch,
} from "@/lib/preferences/savedSearches";
import {
  createInitialTasteProfile,
  DEFAULT_TRIP_BRIEF,
  deleteUserData,
  getScopedStorageKey,
  saveSavedTrips,
} from "@/lib/preferences/storage";
import { livePrice } from "@/lib/pricing/price";

const ANNA = "anna@example.test";
const BEN = "ben@example.test";
const TODAY = "2027-03-01";
const HOUR = 3_600_000;

const stored = new Map<string, string>();
/** Characters that fit into the browser. */
let room = Infinity;
let isBlocked = false;

beforeEach(() => {
  stored.clear();
  room = Infinity;
  isBlocked = false;
  const localStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      const others = [...stored].filter(([name]) => name !== key);
      const used = others.reduce((sum, [, text]) => sum + text.length, 0);
      if (used + value.length > room) throw new Error("QuotaExceededError");
      stored.set(key, value);
    },
    removeItem: (key: string) => stored.delete(key),
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      get localStorage() {
        if (isBlocked) throw new Error("SecurityError");
        return localStorage;
      },
    },
  });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

const [lisbon, porto] = generateOfflineBatch({
  brief: DEFAULT_TRIP_BRIEF,
  excludeDestinations: [],
  count: 3,
  batchIndex: 0,
}).itineraries.map((card) => ({
  ...card,
  resolvedStartDate: "2027-04-10",
  resolvedEndDate: "2027-04-14",
}));

const inputs = {
  brief: DEFAULT_TRIP_BRIEF,
  skippedCountries: [],
  provider: "auto" as const,
  apiKeys: {},
  isBuiltIn: false,
};
const search: SavedSearch = {
  brief: DEFAULT_TRIP_BRIEF,
  inputs: searchInputsKey(inputs),
  searchedAt: "2027-02-28T10:00:00.000Z",
  isInterrupted: false,
  batchIndex: 1,
  revealed: [],
  notice: null,
  diagnostics: null,
  deck: [lisbon, porto],
};

describe("a saved swipe search", () => {
  test("comes back with its trips, inputs and time, only for the same account", () => {
    assert.equal(saveSearch(search, ANNA), true);
    assert.deepEqual(loadSearch(ANNA, TODAY), search);
    assert.equal(loadSearch(BEN, TODAY), null);
    assert.equal(loadSearch(null, TODAY), null);
  });

  test("an interrupted one is known as such, with or without results", () => {
    saveSearch({ ...search, isInterrupted: true }, ANNA);
    assert.equal(loadSearch(ANNA, TODAY)?.deck.length, 2);
    saveSearch({ ...search, deck: [], searchedAt: null, isInterrupted: true }, ANNA);
    const last = loadSearch(ANNA, TODAY);
    assert.equal(last?.isInterrupted, true);
    assert.equal(last?.searchedAt, null);
  });

  test("leaves out trips that have begun and damaged ones", () => {
    const gone = { ...porto, resolvedStartDate: "2027-02-20" };
    saveSearch({ ...search, deck: [gone, lisbon] }, ANNA);
    assert.deepEqual(loadSearch(ANNA, TODAY)?.deck, [lisbon]);
    saveSearch({ ...search, deck: [gone] }, ANNA);
    assert.equal(loadSearch(ANNA, TODAY), null);
    stored.set(
      getScopedStorageKey("search", ANNA),
      JSON.stringify({ ...search, deck: [{ id: "broken" }, lisbon] })
    );
    assert.deepEqual(loadSearch(ANNA, TODAY)?.deck, [lisbon]);
    stored.set(getScopedStorageKey("search", ANNA), "{not json");
    assert.equal(loadSearch(ANNA, TODAY), null);
  });

  test("remembers that everything was swiped through", () => {
    saveSearch({ ...search, deck: [] }, ANNA);
    assert.equal(loadSearch(ANNA, TODAY)?.searchedAt, search.searchedAt);
  });
});

describe("the inputs of a search", () => {
  const change = (other: Partial<Parameters<typeof searchInputsKey>[0]>) =>
    searchInputsKey({ ...inputs, ...other }) !== search.inputs;

  test("count as changed when a search would find something else", () => {
    assert.ok(change({ brief: { ...DEFAULT_TRIP_BRIEF, totalBudget: 900 } }));
    assert.ok(change({ brief: { ...DEFAULT_TRIP_BRIEF, travelers: 3 } }));
    assert.ok(change({ skippedCountries: ["PT"] }));
    assert.ok(change({ provider: "gemini" }));
    assert.ok(change({ apiKeys: { deepseekApiKey: "made-up-key" } }));
    assert.ok(change({ isBuiltIn: true }));
  });

  test("stay the same for the layover destination, unused dates and the order of a list", () => {
    assert.ok(!change({ brief: { ...DEFAULT_TRIP_BRIEF, destinationIata: "SIN" } }));
    assert.ok(!change({ brief: { ...DEFAULT_TRIP_BRIEF, startDate: "2027-01-01" } }));
    assert.equal(
      searchInputsKey({ ...inputs, skippedCountries: ["PT", "ES"] }),
      searchInputsKey({ ...inputs, skippedCountries: ["ES", "PT"] })
    );
  });

  test("never contain a key", () => {
    const key = searchInputsKey({ ...inputs, apiKeys: { deepseekApiKey: "made-up-key" } });
    assert.ok(!key.includes("made-up-key"));
  });
});

const request: LayoverRequest = {
  origin: { iata: "SIN", city: "Singapore", country: "Singapore" },
  destination: { iata: "MUC", city: "Munich", country: "Germany" },
  earliest: "2027-03-08",
  latest: "2027-03-18",
  maxStopDays: 3,
  travelers: 1,
  currency: "EUR",
};
const ticket = (from: string, to: string, day: string, price: number) => ({
  price,
  bookingUrl: "https://www.kiwi.com/deep",
  flights: [
    {
      from,
      to,
      departure: `${day}T09:00:00`,
      arrival: `${day}T15:00:00`,
      airline: "Test Air",
      stops: 0,
      via: [],
      durationMinutes: 360,
    },
  ],
});
const stopIn = (iata: string, city: string, price: number, day = "2027-03-09"): LayoverOption => ({
  stop: { iata, city, country: "X" },
  choices: [
    { hours: 48, tickets: [ticket("SIN", iata, day, price)], price, extraCost: price - 500 },
  ],
});
const response = (options: LayoverOption[], checkedAt: string, direct = 500): LayoverResponse => ({
  request,
  baseline: ticket("SIN", "MUC", "2027-03-10", direct),
  options,
  checkedAt,
  unpriced: [],
});

describe("a saved layover search", () => {
  const layover = {
    request,
    result: response([stopIn("DXB", "Dubai", 450)], "2027-03-01T08:00:00.000Z"),
    isDone: false,
  };

  test("keeps what an interrupted search found, only for the same account", () => {
    assert.equal(saveLayover(layover, ANNA), true);
    assert.deepEqual(loadLayover(ANNA, TODAY), layover);
    assert.equal(loadLayover(BEN, TODAY), null);
  });

  test("drops stops whose flight has left, and everything once the direct flight has", () => {
    const options = [stopIn("DXB", "Dubai", 450), stopIn("DOH", "Doha", 480, "2027-03-10")];
    saveLayover({ ...layover, result: response(options, "2027-03-01T08:00:00.000Z") }, ANNA);
    const cities = (day: string) =>
      loadLayover(ANNA, day)?.result?.options.map(({ stop }) => stop.city);
    assert.deepEqual(cities("2027-03-09"), ["Dubai", "Doha"]);
    assert.deepEqual(cities("2027-03-10"), ["Doha"]);
    assert.equal(loadLayover(ANNA, "2027-03-11")?.result, null);
    assert.deepEqual(loadLayover(ANNA, "2027-03-11")?.request, request);
  });

  test("continuing adds to it and keeps the time of older prices", () => {
    const early = "2027-03-01T08:00:00.000Z";
    const late = "2027-03-01T10:00:00.000Z";
    const now = Date.parse(late);
    const earlier = response([stopIn("DXB", "Dubai", 450), stopIn("DOH", "Doha", 480)], early);
    const found = {
      ...response([stopIn("DOH", "Doha", 520)], late, 600),
      unpriced: [{ iata: "DXB", city: "Dubai", country: "X" }],
    };
    const merged = mergeLayovers(earlier, found, true, now);
    assert.deepEqual(
      merged.options.map(({ stop, checkedAt, choices }) => [stop.city, checkedAt, choices[0].extraCost]),
      // Compared with the direct flight of today, not with the earlier one.
      [["Dubai", early, -150], ["Doha", undefined, 20]]
    );
    assert.deepEqual(merged.unpriced, []);
    assert.equal(mergeLayovers(null, found, true, now), found);
    // Again an hour later: the time of the price stays the first one.
    assert.equal(mergeLayovers(merged, found, true, now + HOUR).options[0].checkedAt, early);
  });

  test("a finished search lets go of prices older than a day, a running one does not", () => {
    const earlier = response([stopIn("DXB", "Dubai", 450)], "2027-03-01T08:00:00.000Z");
    const found = response([], "2027-03-03T08:00:00.000Z");
    const now = Date.parse(found.checkedAt);
    assert.equal(mergeLayovers(earlier, found, false, now).options.length, 1);
    assert.equal(mergeLayovers(earlier, found, true, now).options.length, 0);
  });
});

describe("checked prices of a trip", () => {
  const checkedAt = "2027-02-28T10:00:00.000Z";
  const price = livePrice({ amount: 200, currency: "EUR", sourceLabel: "Kiwi.com", checkedAt });
  const checked = { ...lisbon, flight: { ...lisbon.flight, price } };

  test("are found again for the same trip, not for other dates or people", () => {
    saveCheckedTrip(lisbon, checked, ANNA);
    assert.deepEqual(findCheckedTrip(lisbon, ANNA, TODAY), checked);
    assert.equal(findCheckedTrip(lisbon, BEN, TODAY), null);
    assert.equal(findCheckedTrip({ ...lisbon, travelers: 3 }, ANNA, TODAY), null);
    assert.equal(findCheckedTrip({ ...lisbon, resolvedEndDate: "2027-04-20" }, ANNA, TODAY), null);
    assert.equal(findCheckedTrip(lisbon, ANNA, "2027-04-11"), null);
  });

  test("do not pile up", () => {
    for (let n = 0; n < 30; n += 1) saveCheckedTrip({ ...lisbon, id: `trip-${n}` }, checked, ANNA);
    assert.equal(JSON.parse(stored.get(getScopedStorageKey("prices", ANNA))!).length, 12);
    assert.ok(findCheckedTrip({ ...lisbon, id: "trip-29" }, ANNA, TODAY));
  });
});

describe("a browser that is full or refuses to store", () => {
  test("never leaves the results of other inputs behind", () => {
    saveSearch({ ...search, deck: [] }, ANNA);
    room = 100;
    assert.equal(saveSearch(search, ANNA), false);
    assert.equal(loadSearch(ANNA, TODAY), null);
  });

  test("does not lose saved trips", () => {
    saveSavedTrips([lisbon], ANNA);
    const trips = stored.get(getScopedStorageKey("saved", ANNA))!;
    room = trips.length + 10;
    assert.equal(saveSearch(search, ANNA), false);
    assert.equal(stored.get(getScopedStorageKey("saved", ANNA)), trips);
  });

  test("works without any storage", () => {
    isBlocked = true;
    assert.equal(saveSearch(search, ANNA), false);
    assert.equal(loadSearch(ANNA, TODAY), null);
    assert.equal(loadLayover(ANNA, TODAY), null);
    assert.equal(findCheckedTrip(lisbon, ANNA, TODAY), null);
    assert.deepEqual(loadView(ANNA), { tab: "discover", searchMode: "discover" });
  });
});

test("deleting the data of one account takes its searches along and no others", () => {
  for (const email of [ANNA, BEN]) {
    saveSearch(search, email);
    saveLayover({ request, result: null, isDone: false }, email);
    saveCheckedTrip(lisbon, lisbon, email);
    saveView({ tab: "search", searchMode: "stopover" }, email);
    saveFeed(
      { filter: "beach", seed: 2, limit: 8, hidden: ["LIS"], taste: createInitialTasteProfile() },
      email
    );
  }
  deleteUserData(ANNA);
  assert.equal([...stored.keys()].filter((key) => key.includes("anna")).length, 0);
  assert.equal([...stored.keys()].length, 5);
  assert.equal(loadFeed(BEN)?.filter, "beach");
  assert.deepEqual(loadView(BEN), { tab: "search", searchMode: "stopover" });
});

test("the age of a result reads naturally", () => {
  const now = Date.parse("2027-03-10T12:00:00.000Z");
  const ago = (ms: number) => formatAge(new Date(now - ms).toISOString(), now);
  assert.equal(ago(20_000), "just now");
  assert.equal(ago(60_000), "1 minute ago");
  assert.equal(ago(3 * HOUR), "3 hours ago");
  assert.equal(ago(47 * HOUR), "1 day ago");
  assert.match(ago(10 * 24 * HOUR), /^on (Feb 28|Mar 1)$/);
  assert.equal(formatAge("nonsense", now), "at an unknown time");
});

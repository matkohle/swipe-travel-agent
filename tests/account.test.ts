import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, test } from "node:test";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { mergeTasteProfiles, recordSwipe } from "@/lib/preferences/engine";
import { canSearchLive } from "@/lib/preferences/liveAccess";
import {
  createInitialTasteProfile,
  deleteUserData,
  getScopedStorageKey,
  loadApiKeys,
  loadOnboarded,
  loadSavedTrips,
  loadTasteProfile,
  loadTripBrief,
  saveApiKeys,
  saveOnboarded,
  saveSavedTrips,
  saveTasteProfile,
  saveTripBrief,
  DEFAULT_TRIP_BRIEF,
} from "@/lib/preferences/storage";
import {
  findVisitorData,
  hasAccountTrips,
  moveVisitorDataToAccount,
} from "@/lib/preferences/visitorData";
import type { ItineraryCard, TripBrief } from "@/types/travel";

const ANNA = "anna@example.test";
const BEN = "ben@example.test";

const stored = new Map<string, string>();
let isStorageFull = false;

beforeEach(() => {
  stored.clear();
  isStorageFull = false;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        get length() {
          return stored.size;
        },
        key: (index: number) => [...stored.keys()][index] ?? null,
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (isStorageFull) throw new Error("QuotaExceededError");
          stored.set(key, value);
        },
        removeItem: (key: string) => stored.delete(key),
      },
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

const [lisbon, porto, rome] = generateOfflineBatch({
  brief: DEFAULT_TRIP_BRIEF,
  excludeDestinations: [],
  count: 3,
  batchIndex: 0,
}).itineraries;
const cities = (trips: ItineraryCard[]) =>
  trips.map((trip) => trip.destinationCity);

/** What the app stores when someone likes trips. No email means a visitor. */
function like(trips: ItineraryCard[], email?: string) {
  saveSavedTrips([...trips, ...loadSavedTrips(email)], email);
  saveTasteProfile(
    trips.reduce(
      (profile, trip) => recordSwipe(profile, trip, "save"),
      loadTasteProfile(email)
    ),
    email
  );
}

function searchWith(brief: Partial<TripBrief>, email?: string) {
  saveTripBrief({ ...DEFAULT_TRIP_BRIEF, ...brief }, email);
  saveOnboarded(true, email);
}

describe("a visitor without an account", () => {
  test("keeps trips, taste and trip settings", () => {
    like([lisbon]);
    searchWith({ totalBudget: 900 });

    assert.deepEqual(loadSavedTrips(), [lisbon]);
    assert.equal(loadTasteProfile().totalSwipes, 1);
    assert.equal(loadTripBrief().totalBudget, 900);
    assert.equal(loadOnboarded(), true);
  });

  test("starts clean when the stored data is damaged", () => {
    stored.set(getScopedStorageKey("saved"), "{not json");
    stored.set(getScopedStorageKey("taste"), '{"version":7}');
    stored.set(getScopedStorageKey("brief"), "[]");
    stored.set(getScopedStorageKey("onboarded"), '"yes"');

    assert.deepEqual(loadSavedTrips(), []);
    assert.deepEqual(loadTasteProfile(), createInitialTasteProfile());
    assert.deepEqual(loadTripBrief(), DEFAULT_TRIP_BRIEF);
    assert.equal(loadOnboarded(), false);
    assert.equal(findVisitorData(ANNA), null);
  });

  test("keeps readable trips next to damaged and old ones", () => {
    const old = JSON.parse(
      readFileSync(
        new URL(
          "./fixtures/saved/offline-porto-before-price-basis.json",
          import.meta.url
        ),
        "utf8"
      )
    );
    stored.set(
      getScopedStorageKey("saved"),
      JSON.stringify([{ id: "broken" }, old, lisbon])
    );
    const trips = loadSavedTrips();
    assert.equal(trips.length, 2);
    assert.equal(trips[0].flight.price.basis, "estimate");
    assert.deepEqual(trips[1], lisbon);
  });

  test("sees neither the data nor the keys of an account", () => {
    like([lisbon], ANNA);
    saveApiKeys({ serpApiKey: "fake-key" }, ANNA);

    assert.deepEqual(loadSavedTrips(), []);
    assert.deepEqual(loadApiKeys(), {});
  });
});

describe("signing in after saving as a visitor", () => {
  test("changes nothing until the person says the data is theirs", () => {
    like([porto], ANNA);
    like([lisbon]);

    assert.deepEqual(findVisitorData(ANNA), { tripCount: 1 });
    assert.deepEqual(loadSavedTrips(ANNA), [porto]);
    assert.deepEqual(loadSavedTrips(), [lisbon]);
  });

  test("gives a new account everything", () => {
    like([lisbon, porto]);
    searchWith({ totalBudget: 900 });

    assert.equal(moveVisitorDataToAccount(ANNA), true);

    assert.deepEqual(loadSavedTrips(ANNA), [lisbon, porto]);
    assert.equal(loadTasteProfile(ANNA).totalSwipes, 2);
    assert.equal(loadTripBrief(ANNA).totalBudget, 900);
    assert.equal(loadOnboarded(ANNA), true);
  });

  test("adds to an account without replacing its trips, settings or keys", () => {
    like([porto], ANNA);
    searchWith({ totalBudget: 2500 }, ANNA);
    saveApiKeys({ serpApiKey: "fake-key" }, ANNA);
    like([lisbon, porto]);
    searchWith({ totalBudget: 900 });

    assert.equal(moveVisitorDataToAccount(ANNA), true);

    assert.deepEqual(loadSavedTrips(ANNA), [lisbon, porto]);
    assert.equal(loadTasteProfile(ANNA).totalSwipes, 3);
    assert.equal(loadTripBrief(ANNA).totalBudget, 2500);
    assert.equal(loadApiKeys(ANNA).serpApiKey, "fake-key");
  });

  test("keeps two different trips that share an id", () => {
    const forFour = { ...lisbon, travelers: 4 };
    like([lisbon], ANNA);
    like([forFour]);

    moveVisitorDataToAccount(ANNA);

    const trips = loadSavedTrips(ANNA);
    assert.deepEqual(
      trips.map((trip) => trip.travelers),
      [4, lisbon.travelers]
    );
    assert.notEqual(trips[0].id, trips[1].id);
  });

  test("leaves nothing behind for the next person", () => {
    like([lisbon]);
    moveVisitorDataToAccount(ANNA);

    assert.deepEqual(loadSavedTrips(), []);
    assert.equal(findVisitorData(BEN), null);
    assert.deepEqual(loadSavedTrips(BEN), []);
  });

  test("loses nothing when the browser cannot store it", () => {
    like([porto], ANNA);
    like([lisbon]);
    isStorageFull = true;

    assert.equal(moveVisitorDataToAccount(ANNA), false);

    assert.deepEqual(loadSavedTrips(), [lisbon]);
    assert.deepEqual(loadSavedTrips(ANNA), [porto]);
  });

  test("does not ask when there is nothing to add", () => {
    assert.equal(findVisitorData(ANNA), null);
    searchWith({}, ANNA);
    searchWith({ totalBudget: 900 });
    assert.equal(findVisitorData(ANNA), null);
  });
});

describe("accounts in one browser", () => {
  test("data stored before sign-in became optional is found again", () => {
    stored.set("drift:u:anna%40example.test:saved:v1", JSON.stringify([rome]));
    stored.set(
      "drift:u:anna%40example.test:api-keys:v1",
      '{"geminiApiKey":"fake-key"}'
    );
    assert.deepEqual(cities(loadSavedTrips(" Anna@Example.test")), [
      rome.destinationCity,
    ]);
    assert.equal(loadApiKeys(ANNA).geminiApiKey, "fake-key");
  });

  test("signing out hides the trips, and only says that some exist", () => {
    assert.equal(hasAccountTrips(), false);
    like([lisbon]);
    assert.equal(hasAccountTrips(), false);
    saveSavedTrips([], BEN);
    assert.equal(hasAccountTrips(), false);
    like([porto], ANNA);
    assert.equal(hasAccountTrips(), true);
    assert.deepEqual(loadSavedTrips(), [lisbon]);
  });

  test("deleting an account removes all of its data and nobody else's", () => {
    for (const email of [ANNA, BEN, undefined]) {
      like([lisbon], email);
      searchWith({}, email);
    }
    saveApiKeys({ serpApiKey: "fake-key" }, ANNA);
    saveApiKeys({ serpApiKey: "fake-key" }, BEN);
    // Written by the key setup that no longer exists.
    stored.set(getScopedStorageKey("keySetup", ANNA), "true");

    deleteUserData("Anna@example.test ");

    assert.ok(![...stored.keys()].some((key) => key.includes("anna")));
    assert.equal(loadApiKeys(BEN).serpApiKey, "fake-key");
    assert.deepEqual(loadSavedTrips(BEN), [lisbon]);
    assert.deepEqual(loadSavedTrips(), [lisbon]);
  });

  test("a visitor can delete their data without touching an account", () => {
    like([lisbon], ANNA);
    like([porto]);
    searchWith({});

    deleteUserData(null);

    assert.deepEqual([...stored.keys()].sort(), [
      getScopedStorageKey("saved", ANNA),
      getScopedStorageKey("taste", ANNA),
    ]);
  });
});

test("joining two taste profiles counts every swipe once", () => {
  const empty = createInitialTasteProfile();
  const a = recordSwipe(empty, lisbon, "save");
  const b = recordSwipe(empty, porto, "pass", "too-pricey");
  assert.deepEqual(mergeTasteProfiles(a, empty), a);
  assert.deepEqual(mergeTasteProfiles(empty, b), b);

  const both = mergeTasteProfiles(a, b);
  assert.deepEqual(
    [both.totalSwipes, both.rightSwipes, both.leftSwipes],
    [2, 1, 1]
  );
  assert.equal(both.dislikeReasonCounts["too-pricey"], 1);
  assert.equal(both.excludedDestinations.length, 2);
  assert.equal(both.recentSignals.length, 2);
  const { flightWeight, stayWeight, activitiesWeight } =
    both.budgetSplitPreference;
  assert.ok(Math.abs(flightWeight + stayWeight + activitiesWeight - 1) < 0.001);
});

test("the server is only asked with a session and at least one key", () => {
  const none = { configured: [], liveTravelEngines: [] };
  const server = { configured: ["gemini" as const], liveTravelEngines: [] };
  const own = { searchApiKey: "fake-key" };

  assert.equal(canSearchLive(false, own, server), false);
  assert.equal(canSearchLive(true, {}, none), false);
  assert.equal(canSearchLive(true, { geminiModel: "x" }, none), false);
  assert.equal(canSearchLive(true, {}, null), false);
  assert.equal(canSearchLive(true, own, null), true);
  assert.equal(canSearchLive(true, {}, server), true);
});

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { getBudgetFit, formatItinerarySummaryText, withStayForBudget } from "@/components/cardHelpers";
import { buildItineraryPrompt, parseRawModelItineraries } from "@/lib/ai/prompts";
import { photoAtWidth } from "@/lib/constants/images";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { applyDislikeReason, computeTasteInsights, forgetPasses, recordSwipe } from "@/lib/preferences/engine";
import { nearbyAirports } from "@/lib/preferences/nearbyAirports";
import { isBeachSeason } from "@/lib/preferences/beachSeason";
import { getTripReason } from "@/lib/preferences/reason";
import {
  DEFAULT_TRIP_BRIEF,
  createInitialTasteProfile,
  getScopedStorageKey,
  loadSavedTrips,
  loadTripBrief,
} from "@/lib/preferences/storage";
import { findDateProblem, getTravelWindows, renewPastDates } from "@/lib/preferences/tripDates";
import { describeFit, getTripCost } from "@/lib/pricing/budget";
import { searchAirports } from "@/lib/constants/airports";
import {
  ItineraryCardSchema,
  TripBriefSchema,
  TripKindSchema,
  kindsOf,
  type ItineraryCard,
  type LearnedTasteProfile,
  type TripBrief,
} from "@/types/travel";

const brief: TripBrief = {
  ...DEFAULT_TRIP_BRIEF,
  timeframeMode: "exact",
  startDate: "2027-06-10",
  endDate: "2027-06-15",
};
const search = (changes: Partial<TripBrief> = {}, count = 100) =>
  generateOfflineBatch({
    brief: { ...brief, ...changes },
    excludeDestinations: [],
    count,
    batchIndex: 0,
  });
const reasonOf = (
  card: ItineraryCard,
  changes: Partial<TripBrief> = {},
  taste?: LearnedTasteProfile
) =>
  getTripReason({
    kinds: kindsOf(card),
    styles: card.styles,
    cost: getTripCost(card),
    route: { originIata: "MUC", destinationIata: card.destinationIata },
    startDate: card.resolvedStartDate,
    nights: card.stay.nights,
    brief: { ...brief, ...changes },
    taste,
  });
const cardFor = (iata: string) =>
  search().itineraries.find((card) => card.destinationIata === iata)!;

describe("kinds of trip", () => {
  test("every kind has built-in trips, and they come before all others", () => {
    for (const kind of TripKindSchema.options) {
      const matches = search({ tripKinds: [kind] }).itineraries.map((card) =>
        kindsOf(card).includes(kind)
      );
      const count = matches.filter(Boolean).length;
      assert.ok(count >= 4, `${kind}: ${count}`);
      assert.ok(matches.slice(0, count).every(Boolean), kind);
      assert.equal(matches.length, search().itineraries.length);
    }
  });

  test("someone who asked for a kind gets no surprise trip in between", () => {
    const { itineraries } = search({ tripKinds: ["beach"] }, 4);
    assert.ok(itineraries.every((card) => !card.isWildcard));
    assert.ok(itineraries.every((card) => kindsOf(card).includes("beach")));
  });

  test("a trip from before kinds existed gets them from its styles", () => {
    assert.deepEqual(
      kindsOf({ styles: ["nightlife", "city-culture", "art-design"] }),
      ["party", "city", "culture"]
    );
  });
});

describe("without a budget", () => {
  test("nothing is filtered, compared or said about a budget", () => {
    const { itineraries, notice } = search();
    assert.equal(notice, undefined);
    assert.ok(itineraries.length >= 24);
    for (const card of itineraries) {
      assert.ok(ItineraryCardSchema.safeParse(card).success);
      assert.ok(!("budgetDelta" in card));
      assert.equal(getBudgetFit(card), null);
      const said = `${reasonOf(card)} ${card.whyThisFits} ${formatItinerarySummaryText(card)}`;
      assert.doesNotMatch(said, /(over|under|on|your|fits) [^.]*budget\b|undefined/i);
      assert.doesNotMatch(said, /NaN/); // NAN is an airport
    }
  });

  test("the prompt for an AI model has no amount", () => {
    const { systemInstruction, userPrompt } = buildItineraryPrompt(
      { brief, excludeDestinations: [], count: 3, batchIndex: 0 },
      { startDate: "2027-06-10", endDate: "2027-06-15", durationDays: 5 }
    );
    assert.doesNotMatch(systemInstruction + userPrompt, /undefined/);
    assert.match(userPrompt, /Budget Ceiling: none given/);
  });

  test("a budget of 100 is allowed and shows the cheapest with the gap", () => {
    const { itineraries, notice } = search({ totalBudget: 100 }, 4);
    assert.match(notice ?? "", /None of these trips is likely to fit €100/);
    const costs = itineraries.map((card) => getTripCost(card).cheapestTotal);
    assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
    const shown = withStayForBudget(itineraries[0]);
    assert.equal(getTripCost(shown).total, costs[0]);
    assert.match(reasonOf(shown, { totalBudget: 100 }), / Over your €100\.$/);
  });
});

describe("settings from earlier versions", () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: (key: string) => stored.get(key) ?? null },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  const oldBrief = {
    originCity: "Frankfurt",
    originIata: "FRA",
    totalBudget: 1800,
    currency: "EUR",
    timeframeMode: "flexible",
    flexibleDays: 4,
    flexibleWindow: "Next month",
    travelers: 2,
    preferredRegion: "europe",
    travelStyles: ["beach-sun", "relaxed-pace", "hidden-gems"],
    includeActivities: true,
  };

  test("an old search loads, with its budget, and its styles become kinds", () => {
    stored.set(getScopedStorageKey("brief"), JSON.stringify(oldBrief));
    const loaded = loadTripBrief();
    assert.equal(loaded.originIata, "FRA");
    assert.equal(loaded.totalBudget, 1800);
    assert.deepEqual(loaded.tripKinds, ["beach", "relaxing"]);
    assert.ok(!("travelStyles" in loaded));
    assert.deepEqual(TripBriefSchema.parse(loaded), loaded);
  });

  test("today's kinds win over left-over styles", () => {
    const parsed = TripBriefSchema.parse({ ...oldBrief, tripKinds: ["food"] });
    assert.deepEqual(parsed.tripKinds, ["food"]);
  });

  test("a saved AI trip loses the flight details nobody checked", () => {
    const card = cardFor("OPO");
    const flight = { ...card.flight, airline: "Air Guess", flightNumber: "AG 1", departureTime: "07:10", arrivalTime: "09:55", stops: 0 };
    stored.set(
      getScopedStorageKey("saved"),
      JSON.stringify([
        { ...card, providerUsed: "gemini", flight },
        {
          ...card,
          id: "live",
          flight: {
            ...flight,
            price: { ...flight.price, basis: "live", checkedAt: "2026-12-01T10:00:00Z" },
          },
        },
      ])
    );
    const [guessed, live] = loadSavedTrips();
    assert.doesNotMatch(JSON.stringify(guessed.flight), /Guess|AG 1|07:10|09:55|"stops"/);
    assert.deepEqual(guessed.flight.price, card.flight.price);
    assert.equal(live.flight.flightNumber, "AG 1");
  });
});

describe("the one reason on a card", () => {
  const split = cardFor("SPU");

  test("names the wish it meets, and says when it does not", () => {
    assert.match(reasonOf(split, { tripKinds: ["beach"] }), /^Good for the beach, as you asked\. June is one of its good months\.$/);
    assert.match(reasonOf(split, { tripKinds: ["shopping"] }), /^Not what you asked for, but good for /);
  });

  test("mentions saved trips only after something was saved", () => {
    const fresh = createInitialTasteProfile();
    const passed = recordSwipe(fresh, split, "pass");
    const saved = recordSwipe(fresh, split, "save");
    assert.match(reasonOf(split, {}, passed), /^Good for the beach and nightlife\./);
    assert.match(reasonOf(split, {}, saved), /^You have saved .+ before\./);
  });

  test("puts the budget first when it is a problem", () => {
    const { total, cheapestTotal } = getTripCost(split);
    const tight = Math.round((total + cheapestTotal) / 2);
    const found = search({ totalBudget: tight }).itineraries.find(
      (card) => card.destinationIata === "SPU"
    )!;
    const shown = withStayForBudget(found);
    assert.match(reasonOf(shown, { totalBudget: tight }), / Might fit your €[\d,]+\.$/);
    assert.match(reasonOf(split, { totalBudget: total }), /^Good for/);
  });

  test("a tight budget starts from the simple stay, at its usual price", () => {
    const pick = (totalBudget?: number) =>
      search({ totalBudget }).itineraries.find((card) => card.destinationIata === "SPU")!;
    const { total, cheapestTotal } = getTripCost(pick());
    const tight = pick(Math.round((total + cheapestTotal) / 2));
    const shown = withStayForBudget(tight);
    assert.equal(shown.stay.comfortLevel, "simple");
    assert.deepEqual(shown.stay.price, pick().stayOptions![0].price);
    assert.deepEqual(shown.flight.price, pick().flight.price);
    assert.equal(
      shown.estimatedTotal + shown.budgetDelta!,
      tight.estimatedTotal + tight.budgetDelta!
    );
    assert.deepEqual(withStayForBudget(shown), shown);
    for (const roomy of [pick(), pick(total + 1)]) {
      assert.equal(withStayForBudget(roomy).stay.comfortLevel, "comfortable");
    }
  });
});

test("flight details written by an AI model never reach a card", () => {
  const [card] = parseRawModelItineraries(
    JSON.stringify({
      itineraries: [
        {
          destinationCity: "Porto",
          destinationCountry: "Portugal",
          destinationIata: "OPO",
          region: "europe",
          kinds: ["food", "shopping"],
          flight: { airline: "Air Guess", flightNumber: "AG 1", departureTime: "07:10", arrivalTime: "09:55", stops: 0, durationText: "2h 45m" },
        },
      ],
    }),
    brief,
    { providerUsed: "gemini", groundingMode: "live-google-search", sources: [] }
  );
  assert.doesNotMatch(JSON.stringify(card.flight), /Guess|AG 1|07:10|09:55|2h 45m/);
  assert.deepEqual(kindsOf(card), ["food", "shopping"]);
});

describe("start flow", () => {
  test("offers airports of the same country first, then the nearest", () => {
    const iatas = (zone: string) => nearbyAirports(zone, 6).map(({ iata }) => iata);
    assert.deepEqual(iatas("Europe/Berlin").slice(0, 4).sort(), ["BER", "FRA", "HAM", "MUC"]);
    assert.equal(iatas("Europe/Berlin")[0], "BER");
    assert.equal(iatas("America/New_York")[0], "JFK");
    assert.equal(iatas("Europe/London")[0], "LHR");
    assert.equal(iatas("").length, 6);
    assert.equal(iatas("Antarctica/Troll").length, 6);
  });

  test("offers soon and each coming month once, across the new year", () => {
    const windows = getTravelWindows(new Date(2026, 10, 30));
    assert.deepEqual(windows.slice(0, 4), ["Next 3 months", "December", "January", "February"]);
    assert.equal(windows.at(-1), "October");
    assert.equal(new Set(windows).size, 12);
    for (const day of [28, 29, 30, 31]) {
      assert.equal(getTravelWindows(new Date(2027, 0, day))[1], "February");
    }
  });

  test("explains unusable dates", () => {
    assert.match(findDateProblem("2027-05-01", "", "2027-01-01") ?? "", /Choose the day/);
    assert.match(findDateProblem("2027-05-05", "2027-05-05", "2027-01-01") ?? "", /after/);
    assert.match(findDateProblem("2027-05-01", "2027-06-01", "2027-01-01") ?? "", /21 days/);
    assert.equal(findDateProblem("2027-05-01", "2027-05-22", "2027-01-01"), null);
  });
});

test("photos are asked for at a size a phone can use", () => {
  for (const card of search().itineraries) {
    assert.match(photoAtWidth(card.heroImageUrl, 1280), /\/thumb\/.*\/1280px-[^/]+$/);
  }
  assert.equal(photoAtWidth("https://a0.muscache.com/x.jpg", 500), "https://a0.muscache.com/x.jpg");
});

describe("beach season", () => {
  const inMonth = (month: string) => ({
    startDate: `2027-${month}-10`,
    endDate: `2027-${month}-20`,
    tripKinds: ["beach" as const],
  });

  test("follows latitude, month and hemisphere", () => {
    assert.equal(isBeachSeason("BCN", "2027-01-10"), false);
    assert.equal(isBeachSeason("BCN", "2027-07-10"), true);
    assert.equal(isBeachSeason("SYD", "2027-01-10"), true);
    assert.equal(isBeachSeason("SYD", "2027-07-10"), false);
    assert.equal(isBeachSeason("XXX", "2027-07-10"), undefined);
  });

  test("in winter, warm beaches come first and cold ones say so", () => {
    const cards = search(inMonth("01")).itineraries;
    assert.ok(kindsOf(cards[0]).includes("beach"));
    assert.equal(isBeachSeason(cards[0].destinationIata, "2027-01-10"), true);
    const barcelona = cards.find((card) => card.destinationIata === "BCN")!;
    assert.match(barcelona.whyThisFits, /too cold to swim in January/);
  });

  test("a winter party search does not start with summer islands", () => {
    const party = { ...inMonth("01"), tripKinds: ["party" as const], totalBudget: 350, travelers: 1 };
    const cards = search(party).itineraries;
    const split = cards.findIndex((card) => card.destinationIata === "SPU");
    const berlin = cards.findIndex((card) => card.destinationIata === "BER");
    assert.ok(berlin < split, `Berlin ${berlin}, Split ${split}`);
    assert.match(cards[split].whyThisFits, /good months/);
    const summer = search({ tripKinds: ["party"] }).itineraries;
    assert.doesNotMatch(
      summer.find((card) => card.destinationIata === "SPU")!.whyThisFits,
      /not one of|Outside/
    );
  });

  test("in summer nothing is called too cold in Europe", () => {
    const barcelona = search(inMonth("07")).itineraries.find(
      (card) => card.destinationIata === "BCN"
    )!;
    assert.match(barcelona.whyThisFits, /Good for the beach, as you asked/);
  });

  test("a cold beach is not given as a reason when it was not asked for", () => {
    for (const card of search({ ...inMonth("01"), tripKinds: [] }).itineraries) {
      if (isBeachSeason(card.destinationIata, "2027-01-10")) continue;
      assert.doesNotMatch(card.whyThisFits, /beach/);
    }
  });
});

describe("the budget covers flight and stay, like the price on the card", () => {
  const student: Partial<TripBrief> = {
    originCity: "Frankfurt",
    originIata: "FRA",
    startDate: "2027-01-15",
    endDate: "2027-01-17",
    travelers: 1,
    totalBudget: 350,
    tripKinds: ["party"],
  };
  const costOf = (card: ItineraryCard) => getTripCost(card).cheapestTotal;

  test("things to do never decide whether a trip fits", () => {
    const withTours = search(student, 4);
    const without = search({ ...student, includeActivities: false }, 4);
    assert.ok(costOf(withTours.itineraries[0]) <= 350);
    assert.doesNotMatch(withTours.notice ?? "", /None of these/);
    assert.deepEqual(
      withTours.itineraries.map((card) => card.destinationIata),
      without.itineraries.map((card) => card.destinationIata)
    );
  });

  test("the wished kind comes first unless it is far over budget", () => {
    const seen = new Set<number>();
    for (const totalBudget of [250, 300, 350, 500]) {
      const cards = search({ ...student, totalBudget }).itineraries;
      const groups = cards.map((card) => {
        const cost = costOf(card);
        const fits = cost <= totalBudget;
        if (!kindsOf(card).includes("party")) return fits ? 2 : 3;
        return fits ? 0 : cost <= totalBudget * 1.5 ? 1 : 3;
      });
      assert.deepEqual(groups, [...groups].sort(), String(totalBudget));
      const farOver = cards.filter((_, index) => groups[index] === 3).map(costOf);
      assert.deepEqual(farOver, [...farOver].sort((a, b) => a - b));
      groups.forEach((group) => seen.add(group));
    }
    assert.equal(seen.size, 4);
  });

  test("a card says so when it is not the wished kind, also next to the budget", () => {
    for (const card of search(student).itineraries) {
      const saysSo = /^Not what you asked for/.test(reasonOf(card, student));
      assert.equal(saysSo, !kindsOf(card).includes("party"), card.destinationCity);
    }
  });

  test("never says more than the range allows", () => {
    const say = (low: number, high: number) => describeFit({ low, high }, 350, "EUR");
    assert.equal(say(100, 350), "fits your €350");
    assert.equal(say(180, 475), "might fit your €350");
    assert.equal(say(300, 700), "probably over your €350");
    assert.equal(say(360, 700), "over your €350");
  });
});

describe("the day plan", () => {
  const daysOf = (endDate: string, iata: string) =>
    search({ startDate: "2027-05-13", endDate })
      .itineraries.find((card) => card.destinationIata === iata)!
      .dayByDay.map(({ day, lastDay, title }) => [day, lastDay, /free day/.test(title)]);

  test("days nobody planned are one honest block, and the way home is last", () => {
    assert.deepEqual(daysOf("2027-05-23", "BCN"), [
      [1, undefined, false],
      [2, undefined, false],
      [3, undefined, false],
      [4, 10, true],
      [11, undefined, false],
    ]);
  });

  test("a day-long journey takes the first day", () => {
    const [first, second] = search({ startDate: "2027-01-13", endDate: "2027-01-23" })
      .itineraries.find((card) => card.destinationIata === "SYD")!.dayByDay;
    assert.equal(first.title, "On the way");
    assert.equal(second.day, 2);
  });

  test("short trips have no free days, and every plan is valid", () => {
    assert.deepEqual(daysOf("2027-05-15", "BCN").map(([day]) => day), [1, 2, 3]);
    for (const endDate of ["2027-05-14", "2027-05-17", "2027-06-03"]) {
      for (const card of search({ startDate: "2027-05-13", endDate }).itineraries) {
        assert.ok(ItineraryCardSchema.safeParse(card).success);
        const planned = new Set(card.dayByDay.map(({ day }) => day));
        assert.ok(card.activities.every(({ day }) => planned.has(day)), card.destinationCity);
      }
    }
  });
});

describe("dates that have passed", () => {
  const today = "2027-03-01";
  test("cannot be searched", () => {
    assert.match(findDateProblem("2027-02-28", "2027-03-05", today) ?? "", /has passed/);
    assert.equal(findDateProblem("2027-03-01", "2027-03-05", today), null);
  });

  test("a stored search becomes flexible and keeps its length", () => {
    const old = { ...brief, startDate: "2027-01-10", endDate: "2027-01-17" };
    const renewed = renewPastDates(old, today);
    assert.equal(renewed.timeframeMode, "flexible");
    assert.equal(renewed.flexibleDays, 7);
    assert.ok(TripBriefSchema.safeParse(renewed).success);
    assert.equal(renewPastDates(brief, today), brief);
  });
});

test("cities are found by their German name", () => {
  for (const [name, iata] of [["München", "MUC"], ["Wien", "VIE"], ["Mailand", "MXP"], ["Rom", "FCO"]]) {
    assert.equal(searchAirports(name)[0]?.iata, iata, name);
  }
  assert.equal(searchAirports("qqq").length, 0);
});

test("a beach a day's journey away is not an early idea for four nights", () => {
  const rank = (endDate: string) =>
    search({ startDate: "2027-01-13", endDate, tripKinds: ["beach"] }).itineraries.findIndex(
      (card) => card.destinationIata === "SYD"
    );
  assert.ok(rank("2027-01-23") < rank("2027-01-17"));
});

test("a flexible trip of two nights starts on a Friday", () => {
  for (const flexibleWindow of getTravelWindows()) {
    const [card] = search({ timeframeMode: "flexible", flexibleDays: 2, flexibleWindow }).itineraries;
    assert.equal(new Date(card.resolvedStartDate).getUTCDay(), 5, flexibleWindow);
  }
});

test("a new search brings passed places back, but not those already visited", () => {
  const [first, second] = search().itineraries;
  let taste = recordSwipe(createInitialTasteProfile(), first, "pass");
  taste = recordSwipe(taste, second, "pass");
  taste = applyDislikeReason(taste, second, "been-there");
  assert.equal(taste.excludedDestinations.length, 2);
  const next = forgetPasses(taste);
  assert.equal(next.excludedDestinations.length, 1);
  assert.match(next.excludedDestinations[0], new RegExp(second.destinationIata));
  assert.deepEqual(next.styleScores, taste.styleScores);
});

describe("long flights for short trips", () => {
  const from = (iata: string, city: string, changes: Partial<TripBrief> = {}) =>
    search({
      originIata: iata,
      originCity: city,
      startDate: "2027-01-14",
      endDate: "2027-01-18",
      ...changes,
    }).itineraries;
  const hours = (card: ItineraryCard) => Number(/about (\d+)h/.exec(card.flight.durationText)?.[1] ?? 0);

  test("come after everything closer, and say so", () => {
    for (const cards of [from("MUC", "Munich"), from("PVG", "Shanghai", { tripKinds: ["party"] })]) {
      const early = cards.slice(0, 5);
      assert.ok(early.every((card) => hours(card) < 8), early.map((card) => card.destinationCity).join());
    }
    const sydney = from("MUC", "Munich").find((card) => card.destinationIata === "SYD")!;
    assert.match(
      reasonOf(sydney, { originIata: "MUC", originCity: "Munich" }),
      /each way is a lot for 4 nights/
    );
    assert.match(sydney.honestTradeOff, /The flight is long for 4 nights/);
    assert.match(sydney.flight.durationText, /plus any stops/);
  });

  test("are no surprise either", () => {
    const { itineraries } = search({ startDate: "2027-01-14", endDate: "2027-01-18" }, 5);
    assert.ok(itineraries.every((card) => hours(card) < 8));
  });

  test("are fine with enough nights", () => {
    const sydney = from("MUC", "Munich", { endDate: "2027-01-28" }).find(
      (card) => card.destinationIata === "SYD"
    )!;
    assert.doesNotMatch(sydney.whyThisFits + sydney.honestTradeOff, /a lot for|is long for/);
  });
});

test("the day of the flight home has no evening and no long outing", () => {
  for (const endDate of ["2027-06-12", "2027-06-13", "2027-06-14", "2027-06-20"]) {
    for (const card of search({ endDate }).itineraries) {
      const home = card.stay.nights + 1;
      for (const { day, timeOfDay, durationText, title } of card.activities) {
        assert.ok(day <= home, `${card.destinationCity}: ${title}`);
        if (day < home) continue;
        const isLong = parseFloat(durationText) >= (timeOfDay === "Afternoon" ? 4 : 5);
        assert.ok(timeOfDay !== "Evening" && !isLong, `${card.destinationCity}: ${title}`);
      }
      assert.ok(card.dayByDay.every(({ day, lastDay }) => (lastDay ?? day) <= home));
    }
  }
});

test("a budget above the shown price is mentioned on the card", () => {
  assert.match(reasonOf(cardFor("PRG"), { totalBudget: 9000 }), /Fits your €9,000\.$/);
});

test("a few passes are not called a dislike", () => {
  const { itineraries } = search({ tripKinds: ["beach"] });
  const passed = (count: number) =>
    itineraries
      .slice(0, count)
      .reduce((taste, card) => recordSwipe(taste, card, "pass"), createInitialTasteProfile());
  assert.deepEqual(computeTasteInsights(passed(5)).avoided, []);
  assert.ok(computeTasteInsights(passed(12)).avoided.length > 0);
});

test("cards of one search do not all start the same", () => {
  const cards = search({ tripKinds: ["beach"] }).itineraries.slice(0, 8);
  const reasons = cards.map((card) =>
    getTripReason({
      kinds: kindsOf(card),
      styles: card.styles,
      cost: getTripCost(card),
      route: { originIata: "MUC", destinationIata: card.destinationIata },
      startDate: card.resolvedStartDate,
      nights: card.stay.nights,
      tagline: card.tagline,
      brief: { ...brief, tripKinds: ["beach"] },
    })
  );
  assert.equal(new Set(reasons).size, reasons.length);
  assert.ok(reasons.every((reason) => !/asked for/.test(reason)));
});

describe("a plan and its flights", () => {
  const planOf = (iata: string, from: string, startDate: string, endDate: string) => {
    const card = search({ originIata: from, startDate, endDate }).itineraries.find(
      ({ destinationIata }) => destinationIata === iata
    )!;
    return { card, titles: card.dayByDay.map(({ title }) => title) };
  };

  test("a morning in town does not follow a long flight, if there is a day to spare", () => {
    const { card, titles } = planOf("BKK", "PEK", "2027-01-15", "2027-01-20");
    assert.equal(titles[0], "Arrive and settle in");
    assert.ok(card.activities.every(({ day }) => day > 1));
    // From close by, the same plan starts at once.
    assert.notEqual(planOf("BKK", "SIN", "2027-01-15", "2027-01-20").titles[0], "Arrive and settle in");
  });

  test("a long outing moves off the day of the flight home, if there is a day to spare", () => {
    for (const endDate of ["2027-01-20", "2027-01-24"]) {
      for (const card of search({ startDate: "2027-01-14", endDate }).itineraries) {
        const home = card.stay.nights + 1;
        const hasSpareDay = card.dayByDay.some(({ title }) => /free day/.test(title));
        if (!hasSpareDay) continue;
        for (const { day, durationText, title } of card.activities) {
          assert.ok(day < home || parseFloat(durationText) < 3, `${card.destinationCity}: ${title}`);
        }
      }
    }
  });

  test("every day of every plan is there once", () => {
    for (const nights of [2, 3, 4, 5, 6, 10, 21]) {
      const endDate = new Date(Date.UTC(2027, 0, 14 + nights)).toISOString().slice(0, 10);
      for (const card of search({ startDate: "2027-01-14", endDate }).itineraries) {
        const days = card.dayByDay.flatMap(({ day, lastDay }) =>
          Array.from({ length: (lastDay ?? day) - day + 1 }, (_, index) => day + index)
        );
        assert.deepEqual(days, Array.from({ length: nights + 1 }, (_, index) => index + 1), card.destinationCity);
      }
    }
  });
});

test("among equal wishes, good months come first", () => {
  const cards = search({ startDate: "2027-01-14", endDate: "2027-01-24", tripKinds: ["beach"] }).itineraries;
  const early = cards.slice(0, 6).map((card) => reasonOf(card, { tripKinds: ["beach"] }));
  assert.ok(early.every((reason) => !/is not one of/.test(reason)), early.join(" | "));
});

test("a beach with rough sea is not sold as a beach trip", () => {
  const phuket = (month: string) => {
    const cards = search({ startDate: `2027-${month}-10`, endDate: `2027-${month}-20`, tripKinds: ["beach"] }).itineraries;
    const index = cards.findIndex((card) => card.destinationIata === "HKT");
    return { index, card: cards[index] };
  };
  const june = phuket("06");
  assert.match(reasonOf(june.card, { tripKinds: ["beach"] }), /the sea is usually rough in June/);
  assert.ok(june.index > phuket("01").index);
  assert.ok(june.card.dayByDay.every(({ summary }) => !/Time for the beach/.test(summary)));
  assert.ok(phuket("01").card.dayByDay.some(({ summary }) => /Time for the beach/.test(summary)));
});

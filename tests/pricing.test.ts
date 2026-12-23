import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { readFileSync } from "node:fs";
import { buildItineraryPrompt, parseRawModelItineraries } from "@/lib/ai/prompts";
import { generateItineraries, rankByBudget } from "@/lib/ai/providerRouter";
import { generateDiscoverFeed, generateOfflineBatch } from "@/lib/demo/offlineData";
import { loadSavedTrips, DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import { getTripCost } from "@/lib/pricing/budget";
import { estimateFlight } from "@/lib/pricing/flight";
import { AI_PRICE_LABEL } from "@/lib/pricing/price";
import { estimateStay } from "@/lib/pricing/stay";
import { generateDemoStopovers } from "@/lib/stopover/demoPrices";
import {
  ItineraryCardSchema,
  PriceSchema,
  StopoverRequestSchema,
  type GenerateItinerariesRequest,
  type ItineraryCard,
  type Price,
  type TripBrief,
} from "@/types/travel";
import { fakeFetch } from "./helpers/fakeProviders";

const BUDGETS = [300, 700, 1500, 4000, 8000, 20_000];
const EVERY_TRIP = 30;

const brief: TripBrief = {
  ...DEFAULT_TRIP_BRIEF,
  originCity: "Frankfurt",
  originIata: "FRA",
  travelers: 1,
  timeframeMode: "exact",
  startDate: "2027-05-13",
  endDate: "2027-05-18",
};
const requestFor = (
  changes: Partial<TripBrief> = {},
  count = EVERY_TRIP
): GenerateItinerariesRequest => ({
  brief: { ...brief, ...changes },
  excludeDestinations: [],
  count,
  batchIndex: 0,
});

const pricesOf = (card: ItineraryCard): Price[] => [
  card.flight.price,
  card.stay.price,
  ...(card.stayOptions ?? []).map((stay) => stay.price),
  ...card.activities.map((activity) => activity.price),
];
const pricesByCity = (cards: ItineraryCard[]) =>
  Object.fromEntries(
    cards
      .map((card) => [
        card.destinationIata,
        { total: card.estimatedTotal, prices: pricesOf(card) },
      ])
      .sort()
  );

function assertHonestEstimates(cards: ItineraryCard[]) {
  assert.ok(cards.length > 0);
  for (const card of cards) {
    assert.ok(ItineraryCardSchema.safeParse(card).success, card.id);
    assert.equal(card.checkedAt, undefined);
    for (const price of pricesOf(card)) {
      assert.equal(price.basis, "estimate");
      assert.equal(price.checkedAt, undefined);
      assert.doesNotMatch(price.sourceLabel, /google|partner|market rate|live/i);
      assert.ok(price.low < price.high || price.amount === 0);
    }
    for (const stay of [card.stay, ...(card.stayOptions ?? [])]) {
      assert.ok(stay.comfortLevel);
      assert.equal(stay.name.toLowerCase(), `${stay.comfortLevel} stay in ${stay.neighborhood}`.toLowerCase());
      assert.equal(stay.rating, undefined);
    }
  }
}

describe("budget never sets a price", () => {
  test("every offline trip costs the same for every budget", () => {
    const [first, ...others] = BUDGETS.map((totalBudget) =>
      pricesByCity(generateOfflineBatch(requestFor({ totalBudget })).itineraries)
    );
    assert.ok(Object.keys(first).length > 20);
    for (const other of others) assert.deepEqual(other, first);
  });

  test("the discover feed shows the same prices as the offline deck", () => {
    const deck = pricesByCity(
      generateOfflineBatch(requestFor({ totalBudget: 700 })).itineraries
    );
    for (const totalBudget of BUDGETS) {
      const feed = generateDiscoverFeed({
        brief: { ...brief, totalBudget },
        count: EVERY_TRIP,
      });
      assert.deepEqual(pricesByCity(feed), deck);
    }
  });

  test("the server path without any key keeps prices and trips the same", async () => {
    const realFetch = globalThis.fetch;
    fakeFetch(() => new Error("offline"));
    try {
      const deck = pricesByCity(
        generateOfflineBatch(requestFor()).itineraries
      );
      for (const totalBudget of [300, 20_000]) {
        const { itineraries } = await generateItineraries(
          requestFor({ totalBudget })
        );
        assert.deepEqual(pricesByCity(itineraries), deck);
      }
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test("demo stopovers ignore the budget too", async () => {
    const run = async (totalBudget: number, travelers: number) =>
      generateDemoStopovers(
        StopoverRequestSchema.parse({
          origin: { iata: "ZRH", city: "Zurich", country: "Switzerland" },
          destination: { iata: "SIN", city: "Singapore", country: "Singapore" },
          startDate: "2027-03-01",
          totalNights: 14,
          travelers,
          totalBudget,
          currency: "EUR",
        })
      );
    const low = await run(300, 1);
    const high = await run(20_000, 1);
    assert.deepEqual(low.options, high.options);
    assert.deepEqual(low.baseline, high.baseline);
    assert.equal(low.checkedAt, undefined);
    assert.equal(low.baseline?.destinationStay?.name, "Comfortable stay in Singapore");
    // Two people share one room, so only the flights double.
    const pair = await run(300, 2);
    assert.equal(
      pair.baseline?.destinationStay?.totalPrice,
      low.baseline?.destinationStay?.totalPrice
    );
    assert.equal(pair.baseline?.flightPrice, (low.baseline?.flightPrice ?? 0) * 2);
  });
});

describe("estimates", () => {
  test("offline trips never claim a source, a check time or a named hotel", () => {
    assertHonestEstimates(generateOfflineBatch(requestFor()).itineraries);
    assertHonestEstimates(generateDiscoverFeed({ brief, count: EVERY_TRIP }));
  });

  test("two travellers share one room, three need two", () => {
    const porto = (travelers: number) =>
      generateOfflineBatch(requestFor({ travelers })).itineraries.find(
        (card) => card.destinationIata === "OPO"
      )!;
    const [one, two, three] = [1, 2, 3].map(porto);
    assert.equal(two.stay.price.amount, one.stay.price.amount);
    assert.equal(two.stay.rooms, 1);
    assert.equal(three.stay.price.amount, one.stay.price.amount * 2);
    assert.equal(two.flight.price.amount, one.flight.price.amount * 2);
    assert.equal(one.stay.nightlyRate * one.stay.nights, one.stay.price.amount);
  });

  test("distance, season, city and comfort level move the estimate", () => {
    const flight = (destinationIata: string, departureDate = "2027-05-13") =>
      estimateFlight({
        originIata: "FRA",
        destinationIata,
        departureDate,
        travelers: 1,
        currency: "EUR",
      }).amount;
    assert.ok(flight("PRG") < flight("OPO") && flight("OPO") < flight("HND"));
    assert.ok(flight("OPO", "2027-02-10") < flight("OPO"));
    assert.ok(flight("OPO", "2027-08-10") > flight("OPO"));

    const stay = (
      city: string,
      country: string,
      comfortLevel: "simple" | "comfortable" | "special"
    ) => estimateStay({ city, country, comfortLevel, currency: "EUR" });
    const bangkok = stay("Bangkok", "Thailand", "comfortable");
    const newYork = stay("New York", "United States", "comfortable");
    assert.ok(bangkok.amount < newYork.amount);
    assert.ok(stay("Porto", "Portugal", "simple").amount < stay("Porto", "Portugal", "special").amount);
    // An unknown place gets a wider range, not a made-up precise one.
    const unknown = stay("Nowhere", "Atlantis", "comfortable");
    assert.ok(unknown.low <= bangkok.low && unknown.high > bangkok.high);
  });

  test("an airport we do not know still gets an estimate", () => {
    const price = estimateFlight({
      originIata: "FRA",
      destinationIata: "XQZ",
      destinationRegion: "oceania",
      departureDate: "2027-05-13",
      travelers: 1,
      currency: "EUR",
    });
    assert.ok(price.low > 500);
  });

  test("a price needs a date exactly when it was looked up", () => {
    const base = { low: 1, high: 3, amount: 2, currency: "EUR", sourceLabel: "x" };
    const checkedAt = "2027-01-01T10:00:00Z";
    const ok = (price: object) => PriceSchema.safeParse({ ...base, ...price }).success;
    assert.ok(ok({ basis: "estimate" }));
    assert.ok(ok({ basis: "live", checkedAt }));
    assert.ok(ok({ basis: "recent-fare", checkedAt }));
    assert.ok(!ok({ basis: "estimate", checkedAt }));
    assert.ok(!ok({ basis: "live" }));
    assert.ok(!ok({ basis: "estimate", amount: 9 }));
  });
});

describe("when little fits the budget", () => {
  test("the cheapest trips come back with the honest gap", () => {
    const all = generateOfflineBatch(requestFor()).itineraries
      .map((card) => getTripCost(card).cheapestTotal)
      .sort((a, b) => a - b);
    const { itineraries, notice } = generateOfflineBatch(
      requestFor({ totalBudget: 300 }, 4),
      "Offline demo mode."
    );
    assert.deepEqual(
      itineraries.map((card) => getTripCost(card).cheapestTotal),
      all.slice(0, 4)
    );
    assert.match(notice ?? "", /No trip we found fits €300/);
    assert.ok(notice?.includes(`€${all[0] - 300} over budget`));
    assert.match(notice ?? "", /Offline demo mode\./);
    for (const card of itineraries) {
      assert.equal(card.budgetDelta, 300 - card.estimatedTotal);
      assert.match(card.whyThisFits, /over your €300 budget/);
    }
  });

  test("trips that only fit with a simple stay say so", () => {
    const { itineraries, notice } = generateOfflineBatch(
      requestFor({ totalBudget: 700 }, 4)
    );
    assert.match(notice ?? "", /These trips fit €700 only with their cheapest stay\./);
    for (const card of itineraries) {
      const cost = getTripCost(card);
      assert.ok(cost.cheapestTotal <= 700 && cost.total > 700);
      assert.match(card.whyThisFits, /with a simple stay/);
    }
  });

  test("a region out of reach is named with its gap", () => {
    const { itineraries, notice } = generateOfflineBatch(
      requestFor({ totalBudget: 900, preferredRegion: "oceania" }, 3)
    );
    assert.equal(itineraries.length, 3);
    assert.match(notice ?? "", /Nothing in Oceania fits €900: the cheapest there is Sydney, about €[\d,]+ over/);
  });

  test("the budget reorders AI and live cards but never edits them", () => {
    const cards = generateOfflineBatch(requestFor()).itineraries;
    for (const totalBudget of BUDGETS) {
      const ranked = rankByBudget(cards, requestFor({ totalBudget }, 4));
      assert.equal(ranked.cards.length, 4);
      for (const card of ranked.cards) assert.ok(cards.includes(card));
    }
  });
});

describe("prices written by an AI model", () => {
  const itinerary = {
    destinationCity: "Porto",
    destinationCountry: "Portugal",
    destinationIata: "OPO",
    region: "europe",
    flight: { airline: "TAP", stops: 0, durationText: "2h 45m" } as object,
    stayOptions: [
      { comfortLevel: "comfortable", name: "Grand Invented Palace", neighborhood: "Ribeira", rating: 4.9 },
    ] as object[],
    activities: [{ title: "Port tasting", day: 1 }] as object[],
  };
  const parse = (changes: Partial<typeof itinerary>, totalBudget: number, travelers = 1) =>
    parseRawModelItineraries(
      JSON.stringify({ itineraries: [{ ...itinerary, ...changes }] }),
      { ...brief, totalBudget, travelers },
      { providerUsed: "gemini", groundingMode: "live-google-search", sources: [] }
    );

  test("missing prices use the estimate, whatever the budget", () => {
    const [first, ...others] = BUDGETS.map((budget) => parse({}, budget));
    assertHonestEstimates(first);
    for (const cards of others) {
      assert.deepEqual(pricesByCity(cards), pricesByCity(first));
    }
    const offline = generateOfflineBatch(requestFor()).itineraries.find(
      (card) => card.destinationIata === "OPO"
    )!;
    assert.deepEqual(first[0].flight.price, offline.flight.price);
    assert.deepEqual(first[0].stay.price, offline.stay.price);
    assert.ok(first[0].activities[0].price.amount > 0);
  });

  test("written prices stay estimates and hotel names are dropped", () => {
    const [card] = parse(
      {
        flight: { price: { amount: 200, sourceUrl: "https://www.google.com/travel" } },
        stayOptions: [{ comfortLevel: "comfortable", name: "Grand Invented Palace", neighborhood: "Ribeira", nightlyRate: 100 }],
        activities: [{ title: "Port tasting", day: 1, price: { amount: 30 } }],
      },
      700,
      2
    );
    assertHonestEstimates([card]);
    assert.equal(card.flight.price.amount, 200);
    assert.equal(card.flight.price.sourceLabel, AI_PRICE_LABEL);
    assert.equal(card.flight.price.sourceUrl, undefined);
    assert.equal(card.stay.price.amount, 500);
    assert.equal(card.estimatedTotal, 730);
    assert.doesNotMatch(JSON.stringify(card), /Invented Palace/);
  });

  test("the prompt gives no price target derived from the budget", () => {
    const prompt = buildItineraryPrompt(
      requestFor({ totalBudget: 1000 }, 3),
      { startDate: "2027-05-13", endDate: "2027-05-18", durationDays: 5 }
    );
    const text = prompt.systemInstruction + prompt.userPrompt;
    assert.match(text, /THE BUDGET NEVER SETS A PRICE/);
    assert.doesNotMatch(text, /<= ?1000|budget split|target around/i);
  });
});

describe("trips saved in the old shape", () => {
  const oldPorto = JSON.parse(
    readFileSync(
      new URL("./fixtures/saved/offline-porto-before-price-basis.json", import.meta.url),
      "utf8"
    )
  );
  let saved: unknown;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: () => JSON.stringify(saved) },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  test("an old offline trip loads without the false label and invented price", () => {
    assert.equal(oldPorto.flight.price.sourceLabel, "Google Flights");
    saved = [oldPorto];
    const [card] = loadSavedTrips();
    assertHonestEstimates([card]);
    const today = generateOfflineBatch(requestFor()).itineraries.find(
      (trip) => trip.destinationIata === "OPO"
    )!;
    assert.deepEqual(card.flight.price, today.flight.price);
    assert.deepEqual(card.stay.price, today.stay.price);
    assert.equal(card.budgetDelta, 8000 - card.estimatedTotal);
    assert.doesNotMatch(JSON.stringify(card), /Residence|market rate|ceiling/);
  });

  test("an old live price stays live with its own date", () => {
    const checkedAt = "2026-11-02T10:00:00.000Z";
    const live = (amount: number, sourceLabel: string) => ({
      amount, currency: "EUR", isEstimate: false, sourceLabel, checkedAt,
    });
    const stay = {
      ...oldPorto.stay,
      name: "Real Listing",
      isLivePrice: true,
      price: live(480, "Live · SerpApi"),
    };
    saved = [
      {
        ...oldPorto,
        providerUsed: "gemini",
        groundingMode: "live-serpapi",
        checkedAt,
        flight: { ...oldPorto.flight, isLivePrice: true, price: live(210, "Google Flights · SerpApi") },
        stay,
        stayOptions: [stay],
        activities: [],
      },
    ];
    const [card] = loadSavedTrips();
    assert.deepEqual(
      [card.flight.price.basis, card.flight.price.amount, card.flight.price.checkedAt],
      ["live", 210, checkedAt]
    );
    assert.equal(card.stay.name, "Real Listing");
    assert.equal(card.stay.price.basis, "live");
    assert.equal(card.estimatedTotal, 690);
  });

  test("an old AI trip keeps its figure but loses the label", () => {
    const relabel = <T extends { price: object }>(item: T) => ({
      ...item,
      price: { ...item.price, isEstimate: true, sourceLabel: "Google Search" },
    });
    saved = [
      {
        ...oldPorto,
        providerUsed: "gemini",
        groundingMode: "live-google-search",
        flight: relabel(oldPorto.flight),
        stay: relabel(oldPorto.stay),
        stayOptions: oldPorto.stayOptions.map(relabel),
        activities: oldPorto.activities.map(relabel),
      },
    ];
    const [card] = loadSavedTrips();
    assertHonestEstimates([card]);
    assert.equal(card.flight.price.amount, oldPorto.flight.price.amount);
    assert.equal(card.flight.price.sourceLabel, AI_PRICE_LABEL);
  });

  test("today's trips survive a round trip and a broken one does not take the others along", () => {
    const { itineraries } = generateOfflineBatch(requestFor({}, 3));
    saved = [...itineraries, { id: "broken" }, oldPorto];
    const loaded = loadSavedTrips();
    assert.equal(loaded.length, 4);
    assert.deepEqual(loaded.slice(0, 3), JSON.parse(JSON.stringify(itineraries)));
  });
});

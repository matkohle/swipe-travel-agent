import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { parseReasons } from "@/lib/ai/stopoverReasons";
import {
  MAX_CALLS_PER_SEARCH,
  SearchSession,
  clearProviderCache,
} from "@/lib/search/providers/session";
import { resolveEffectiveTravelKeys } from "@/lib/search/travelEngines";
import { generateDemoStopovers } from "@/lib/stopover/demoPrices";
import { needsFlightKey } from "@/lib/stopover/flightKey";
import { createLivePriceSource } from "@/lib/stopover/livePrices";
import {
  optimizeStopover,
  type StopoverPriceSource,
} from "@/lib/stopover/optimizer";
import {
  compareCosts,
  planStopoverLegs,
  rankOptions,
  shortlistStopovers,
  splitNights,
} from "@/lib/stopover/plan";
import {
  StopoverRequestSchema,
  StopoverResponseSchema,
  type FlightSearchSpec,
} from "@/types/travel";
import { fakeFetch, fixture } from "./helpers/fakeProviders";

const request = StopoverRequestSchema.parse({
  origin: { iata: "ZRH", city: "Zurich", country: "Switzerland" },
  destination: { iata: "SIN", city: "Singapore", country: "Singapore" },
  startDate: "2027-03-01",
  totalNights: 14,
  travelers: 1,
  totalBudget: 2500,
  currency: "EUR",
});

/** Prices by trip type, so each test states only what matters to it. */
function fakePrices(
  prices: Partial<Record<FlightSearchSpec["tripType"], number | null>>,
  stay: (city: string, nights: number) => number | null = (_, n) => n * 50
) {
  const searches: FlightSearchSpec[] = [];
  const source: StopoverPriceSource = {
    kind: "live",
    callLimit: 14,
    callsLeft: () => 14,
    callsUsed: () => searches.length,
    issues: () => [],
    async flight(search) {
      searches.push(search);
      const price = prices[search.tripType];
      return price == null
        ? null
        : { price, airline: "Test Air", stops: 0, durationText: "5h" };
    },
    async stay({ city, nights }) {
      const totalPrice = stay(city, nights);
      return totalPrice === null ? null : { name: "Hotel", totalPrice, nights };
    },
  };
  return { source, searches };
}

beforeEach(() => clearProviderCache());

describe("date splitting", () => {
  test("the two parts always add up and respect the limits", () => {
    for (let totalNights = 3; totalNights <= 21; totalNights++) {
      const split = splitNights({
        totalNights,
        minStopoverNights: 2,
        maxStopoverNights: 4,
      });
      assert.equal(
        split.nightsAtStopover + split.nightsAtDestination,
        totalNights
      );
      assert.ok(split.nightsAtStopover >= 2 && split.nightsAtStopover <= 4);
      assert.ok(split.nightsAtDestination >= 1);
    }
  });

  test("a stop on the way out comes first, on the way back last", () => {
    const out = planStopoverLegs(request, "IST", "outbound");
    assert.deepEqual(
      out.legs.map((l) => `${l.originIata}-${l.destinationIata} ${l.date}`),
      ["ZRH-IST 2027-03-01", "IST-SIN 2027-03-04", "SIN-ZRH 2027-03-15"]
    );
    assert.deepEqual([out.checkIn, out.checkOut], ["2027-03-01", "2027-03-04"]);

    const back = planStopoverLegs(request, "IST", "return");
    assert.deepEqual(
      back.legs.map((l) => `${l.originIata}-${l.destinationIata} ${l.date}`),
      ["ZRH-SIN 2027-03-01", "SIN-IST 2027-03-12", "IST-ZRH 2027-03-15"]
    );
    assert.deepEqual([back.checkIn, back.checkOut], ["2027-03-12", "2027-03-15"]);
  });

  test("dates stay correct across a clock change and a new year", () => {
    const plan = planStopoverLegs(
      { ...request, startDate: "2026-12-30" },
      "IST",
      "outbound"
    );
    assert.deepEqual(plan.legs.map((l) => l.date), [
      "2026-12-30", "2027-01-02", "2027-01-13",
    ]);
    const spring = planStopoverLegs(
      { ...request, startDate: "2027-03-27" },
      "IST",
      "outbound"
    );
    assert.equal(spring.checkOut, "2027-03-30");
  });
});

describe("savings", () => {
  test("a cheaper flight can still make the trip dearer", () => {
    const costs = compareCosts({
      flightPrice: 700,
      baselineFlightPrice: 742,
      stopoverStayPrice: 300,
      baselineStayPrice: 1120,
      totalNights: 14,
      nightsAtStopover: 3,
    });
    assert.equal(costs.flightDifference, -42);
    assert.equal(costs.addedStayCost, 300);
    assert.equal(costs.destinationStaySaved, 240);
    assert.equal(costs.netDifference, 18);
    // Total difference and net difference must tell the same story.
    assert.equal(costs.totalCost - (742 + 1120), costs.netDifference);
  });

  test("without a stay price there is no net claim", () => {
    const costs = compareCosts({
      flightPrice: 700,
      baselineFlightPrice: 742,
      totalNights: 14,
      nightsAtStopover: 3,
    });
    assert.equal(costs.flightDifference, -42);
    assert.equal(costs.netDifference, undefined);
    assert.equal(costs.isFullyPriced, false);
  });
});

describe("ranking", () => {
  test("whole-trip cost decides, unknown stay prices go last", () => {
    const ranked = rankOptions([
      { id: "unknown", totalCost: 500 },
      { id: "dear", totalCost: 1500, addedStayCost: 100 },
      { id: "cheap", totalCost: 1200, addedStayCost: 400 },
    ]);
    assert.deepEqual(
      ranked.map((o) => (o as unknown as { id: string }).id),
      ["cheap", "dear", "unknown"]
    );
  });

  test("the shortlist stays near the route, one city per country", () => {
    const shortlist = shortlistStopovers("ZRH", "SIN", 6);
    assert.equal(shortlist[0].place.iata, "IST");
    assert.ok(shortlist.every((c) => c.detourPercent <= 40));
    assert.equal(
      new Set(shortlist.map((c) => c.place.country)).size,
      shortlist.length
    );
    assert.ok(!shortlist.some((c) => ["ZRH", "SIN"].includes(c.place.iata)));
  });
});

describe("optimizer", () => {
  test("says so when nothing beats the direct trip, and still shows options", async () => {
    const { source } = fakePrices({
      "round-trip": 600,
      "multi-city": 900,
      "one-way": 400,
    });
    const result = await optimizeStopover(request, source);
    assert.equal(result.beatsBaseline, false);
    assert.equal(result.options.length, 3);
    assert.equal(result.options[0].flightDifference, 300);
  });

  test("separate tickets win only when their sum is lower", async () => {
    const cheap = await optimizeStopover(
      request,
      fakePrices({ "round-trip": 900, "multi-city": 800, "one-way": 200 }).source
    );
    assert.equal(cheap.options[0].ticketType, "separate");
    assert.equal(cheap.options[0].flightPrice, 600);
    assert.equal(cheap.options[0].alternativeFlightPrice, 800);
    assert.equal(cheap.options[0].tickets.length, 3);
    assert.equal(cheap.beatsBaseline, true);

    const dear = await optimizeStopover(
      request,
      fakePrices({ "round-trip": 900, "multi-city": 800, "one-way": 300 }).source
    );
    assert.equal(dear.options[0].ticketType, "multi-city");
    assert.equal(dear.options[0].alternativeFlightPrice, 900);
  });

  test("without a direct price nothing is called a saving", async () => {
    const { source } = fakePrices({ "round-trip": null, "multi-city": 800 });
    const result = await optimizeStopover(request, source);
    assert.equal(result.baseline, null);
    assert.equal(result.beatsBaseline, null);
    assert.equal(result.options[0].flightDifference, undefined);
  });

  test("falls back to separate tickets when no multi-city fare exists", async () => {
    const { source } = fakePrices({ "round-trip": 900, "one-way": 200 });
    const result = await optimizeStopover(request, source);
    assert.equal(result.options.length, 1);
    assert.equal(result.options[0].ticketType, "separate");
  });

  test("a failing description never breaks the search", async () => {
    const { source } = fakePrices({ "round-trip": 900, "multi-city": 800 });
    const result = await optimizeStopover(request, source, async () => {
      throw new Error("model down");
    });
    assert.equal(result.options[0].reasonSource, "route");
  });

  test("the live path stays within the call limit, even with failures", async () => {
    const answer = (url: URL) => {
      const q = url.searchParams;
      if (q.get("engine") === "google_hotels") {
        return fixture("synthetic/serpapi-hotels-ist");
      }
      if (q.get("type") === "3") {
        return fixture("synthetic/serpapi-multi-city-first-leg");
      }
      return fixture(
        q.get("type") === "2"
          ? "synthetic/serpapi-one-way"
          : "synthetic/serpapi-round-trip-outbound"
      );
    };
    const run = (session: SearchSession) =>
      optimizeStopover(
        request,
        createLivePriceSource(
          session,
          resolveEffectiveTravelKeys({ serpApiKey: "k", searchApiKey: "k2" })
        )
      );

    let calls = fakeFetch(answer);
    const result = await run(new SearchSession());
    assert.equal(calls.length, MAX_CALLS_PER_SEARCH);
    assert.equal(result.searchesUsed, calls.length);
    assert.equal(result.baseline?.flightPrice, 742);
    assert.ok(StopoverResponseSchema.safeParse(result).success);

    clearProviderCache();
    calls = fakeFetch(() => fixture("synthetic/serpapi-503"));
    const failed = await run(new SearchSession());
    assert.ok(calls.length <= MAX_CALLS_PER_SEARCH);
    assert.equal(failed.options.length, 0);
    assert.ok(failed.issues.length > 0);
  });
});

describe("demo mode", () => {
  test("is labelled, repeatable and calls nothing", async () => {
    const calls = fakeFetch(() => new Error("no network in demo mode"));
    const first = await generateDemoStopovers(request);
    const second = await generateDemoStopovers(request);
    assert.equal(calls.length, 0);
    assert.equal(first.priceSource, "demo");
    assert.equal(first.searchesUsed, 0);
    assert.deepEqual(first.options, second.options);
    assert.ok(first.options.length > 0);
    assert.ok(StopoverResponseSchema.safeParse(first).success);
  });
});

describe("AI descriptions", () => {
  test("any sentence that mentions money is dropped", () => {
    const places = ["IST", "DOH", "DXB"].map((iata) => ({
      iata,
      city: iata,
      country: iata,
    }));
    const reasons = parseReasons(
      '```json\n{"IST":"Walk the Grand Bazaar.","DOH":"Hotels from €60.","DXB":"A cheap stop."}\n```',
      places
    );
    assert.deepEqual(reasons, { IST: "Walk the Grand Bazaar." });
    assert.deepEqual(parseReasons("no json", places), {});
  });
});

describe("bring your own key", () => {
  test("a person's own flight key is enough, whatever the server has", () => {
    const noServerKey = { liveTravelEngines: [] };
    assert.equal(needsFlightKey({}, noServerKey), true);
    assert.equal(needsFlightKey({ serpApiKey: "own-key" }, noServerKey), false);
    assert.equal(needsFlightKey({ searchApiKey: "own-key" }, noServerKey), false);
  });

  test("a stays-only key does not count, a server flight key does", () => {
    assert.equal(
      needsFlightKey({ apifyApiToken: "token" }, { liveTravelEngines: ["apify"] }),
      true
    );
    assert.equal(needsFlightKey({}, { liveTravelEngines: ["serpapi"] }), false);
  });

  test("an unknown server status leaves the decision to the API route", () => {
    assert.equal(needsFlightKey({}, null), false);
  });
});

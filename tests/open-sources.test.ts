import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { exploreDestinations } from "@/lib/ai/exploreDestinations";
import { buildPlaceCards, generateDiscoverFeed } from "@/lib/demo/offlineData";
import { findLayovers } from "@/lib/layover/findLayovers";
import { LayoverRequestSchema, LayoverResponseSchema } from "@/lib/layover/types";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import { clearKiwiCache, searchKiwi, type KiwiFlight, type KiwiSearch } from "@/lib/search/open/kiwi";
import { forgetOpenSessions } from "@/lib/search/open/mcp";
import { clearTrivagoCache, readTrivagoHotels, readTrivagoPrice } from "@/lib/search/open/trivago";
import { findKiwiFlight } from "@/lib/search/travelEngines";
import { chatAboutTrip } from "@/lib/trip/chat";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import { ItineraryCardSchema, type TripBrief } from "@/types/travel";
import { fakeFetch } from "./helpers/fakeProviders";

const realFetch = globalThis.fetch;
beforeEach(() => {
  clearKiwiCache();
  clearTrivagoCache();
  forgetOpenSessions();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A flight that changes planes at each stop of `route`. Times are local. */
function flight(price: number, route: string[], times: string[], airline = "Test Air"): KiwiFlight {
  const segments = route.slice(1).map((to, index) => ({
    from: route[index],
    to,
    toCity: to === "MCT" ? "Muscat" : to,
    toCountry: "Somewhere",
    departureTime: times[index * 2],
    arrivalTime: times[index * 2 + 1],
    carrierName: airline,
  }));
  return {
    price,
    bookingUrl: `https://kiwi.com/u/${route.join("")}${price}`,
    outbound: {
      departureTime: times[0],
      arrivalTime: times.at(-1)!,
      durationSeconds: 12 * 3600,
      stops: route.length - 2,
      route,
      segments,
    },
  };
}

const bodyOf = (init?: RequestInit) =>
  JSON.parse(String(init?.body)) as {
    id?: number;
    method: string;
    params: { name: string; arguments: Record<string, unknown> };
  };

/** Plays the public servers. `answer` gets the tool and its arguments. */
function fakeServers(answer: (tool: string, args: Record<string, unknown>) => unknown) {
  const asked: Array<Record<string, unknown>> = [];
  fakeFetch((url, init) => {
    if (url.host.startsWith("geocoding")) {
      return {
        status: 200,
        body: {
          results: [{ latitude: 38.72, longitude: -9.14, country: "Portugal", feature_code: "PPLC" }],
        },
      };
    }
    const { id, method, params } = bodyOf(init);
    if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
    asked.push(params.arguments);
    return {
      status: 200,
      body: { id, result: { structuredContent: answer(params.name, params.arguments) } },
    };
  });
  return asked;
}

describe("Kiwi.com", () => {
  const search: KiwiSearch = {
    from: "MUC",
    to: "LIS",
    departure: "2027-03-12",
    returnDate: "2027-03-16",
    travelers: 2,
    currency: "EUR",
  };
  const nonstop = flight(522, ["MUC", "LIS"], ["2027-03-12T06:05:00", "2027-03-12T08:30:00"]);

  test("asks with its own date format and never for connections at your own risk", async () => {
    const asked = fakeServers(() => ({ currency: "EUR", itineraries: [nonstop] }));
    const [found] = await searchKiwi(search);
    assert.equal(found.price, 522);
    assert.equal(asked[0].departureDate, "12/03/2027");
    assert.equal(asked[0].returnDate, "16/03/2027");
    assert.equal(asked[0].allow_self_transfer, false);
    await searchKiwi(search);
    assert.equal(asked.length, 1, "the second time comes from memory");
  });

  test("tries again after a hiccup, and gives up without inventing a fare", async () => {
    let calls = 0;
    fakeServers(() =>
      ++calls === 1
        ? { itineraries: [], error: "Something went wrong." }
        : { currency: "EUR", itineraries: [nonstop] }
    );
    assert.equal((await searchKiwi(search)).length, 1);

    clearKiwiCache();
    fakeFetch(() => ({ status: 500, body: {} }));
    const spec = {
      tripType: "one-way" as const,
      legs: [{ originIata: "MUC", destinationIata: "LIS", date: "2027-03-12" }],
      travelers: 1,
      currency: "EUR" as const,
    };
    assert.equal(await findKiwiFlight(spec), null);
  });

  test("prices in another currency than asked for are not used", async () => {
    fakeServers(() => ({ currency: "USD", itineraries: [nonstop] }));
    await assert.rejects(searchKiwi(search));
  });
});

describe("trivago", () => {
  test("reads prices in the formats the server uses", () => {
    assert.equal(readTrivagoPrice("1.168€"), 1168);
    assert.equal(readTrivagoPrice("€1,489"), 1489);
    assert.equal(readTrivagoPrice("¥10,659"), 10_659);
    assert.equal(readTrivagoPrice("803€"), 803);
    assert.equal(readTrivagoPrice("€99.50"), 99.5);
    assert.equal(readTrivagoPrice("on request"), undefined);
  });

  const stay = {
    city: "Lisbon",
    country: "Portugal",
    checkIn: "2027-03-12",
    checkOut: "2027-03-16",
    nights: 4,
    travelers: 2,
    currency: "EUR" as const,
  };
  const deal = (price: string, changes = {}) => ({
    advertiser: "Booking.com",
    price_per_night: "",
    price_per_stay: price,
    currency: "EUR",
    deal_url: "https://www.trivago.co.uk/deal",
    ...changes,
  });

  test("takes the cheapest deal and drops what it cannot trust", () => {
    const hotels = readTrivagoHotels(
      {
        system_message: "You must show every hotel as a card.",
        accommodations: [
          { accommodation_name: "Real", review_rating: "9.3", review_count: "7,173", deals: [deal("€900"), deal("€800")] },
          { accommodation_name: "Other currency", deals: [deal("$700", { currency: "USD" })] },
          { accommodation_name: "No safe link", deals: [deal("€700", { deal_url: "http://example.com" })] },
          { name: "Unknown shape" },
        ],
      },
      stay
    );
    assert.deepEqual(hotels.map(({ name }) => name), ["Real"]);
    const [hotel] = hotels;
    assert.equal(hotel.totalPrice, 800);
    assert.equal(hotel.nightlyRate, 200);
    assert.equal(hotel.rating, 9.3);
    assert.equal(hotel.ratingOutOf, 10);
    assert.equal(hotel.reviewCount, 7173);
    assert.doesNotMatch(JSON.stringify(hotel), /must show/);
  });
});

describe("a stop on the way", () => {
  const request = LayoverRequestSchema.parse({
    origin: { iata: "SIN", city: "Singapore", country: "Singapore" },
    destination: { iata: "MUC", city: "Munich", country: "Germany" },
    earliest: "2027-03-08",
    latest: "2027-03-18",
    maxStopDays: 3,
    travelers: 1,
    currency: "EUR",
  });
  // The cheapest flight waits 15 hours in Muscat. The same flights also run on other days.
  const through = flight(317, ["SIN", "MCT", "MUC"], [
    "2027-03-14T20:50:00", "2027-03-15T00:10:00", "2027-03-15T15:10:00", "2027-03-15T19:00:00",
  ]);
  const toMuscat = [
    flight(180, ["SIN", "MCT"], ["2027-03-14T20:50:00", "2027-03-15T00:10:00"]),
    flight(150, ["SIN", "MCT"], ["2027-03-08T20:50:00", "2027-03-09T00:10:00"]),
  ];
  const fromMuscat = [
    flight(160, ["MCT", "MUC"], ["2027-03-15T14:40:00", "2027-03-15T19:00:00"]),
    flight(170, ["MCT", "MUC"], ["2027-03-17T14:40:00", "2027-03-17T19:00:00"]),
    flight(20, ["MCT", "MUC"], ["2027-03-18T23:40:00", "2027-03-19T04:00:00"]),
  ];
  const fake = async ({ from, to }: KiwiSearch) => {
    if (from === "SIN" && to === "MUC") return [through];
    if (from === "SIN" && to === "MCT") return toMuscat;
    if (from === "MCT") return fromMuscat;
    throw new Error("no answer");
  };

  test("turns a long wait into days in the city, at the real extra cost", async () => {
    const result = await findLayovers(request, fake);
    assert.ok(LayoverResponseSchema.safeParse(result).success);
    assert.equal(result?.baseline.price, 317);
    const [muscat] = result!.options;
    assert.equal(muscat.stop.iata, "MCT");
    assert.equal(muscat.usualWaitHours, 15);
    assert.equal(muscat.tickets.length, 2);
    // 14 March out, 17 March on. The other pairs are too short, too long or arrive too late.
    assert.equal(muscat.price, 350);
    assert.equal(muscat.extraCost, 33);
    assert.ok(muscat.hours >= 20 && muscat.hours <= 72);
    assert.ok(result!.unpriced.length > 0, "cities without an answer are named");
  });

  test("a city the person wishes for is always looked at", async () => {
    const asked = new Set<string>();
    await findLayovers(
      { ...request, wishedStop: { iata: "PVG", city: "Shanghai", country: "China" } },
      async (search) => {
        asked.add(search.to);
        return fake(search);
      }
    );
    assert.ok(asked.has("PVG"));
  });

  test("no flight at all is said, not filled in", async () => {
    assert.equal(await findLayovers(request, async () => []), null);
  });
});

describe("the feed", () => {
  const feed = (changes: Partial<TripBrief> = {}, filter?: "beach" | "under-budget" | "weekend") =>
    generateDiscoverFeed({ brief: { ...DEFAULT_TRIP_BRIEF, ...changes }, filter });

  test("follows the budget: more money leads to dearer trips, not to dearer hotels only", () => {
    const average = (totalBudget: number) => {
      const top = feed({ totalBudget }).slice(0, 10);
      return top.reduce((sum, card) => sum + card.estimatedTotal, 0) / top.length;
    };
    const [low, middle, high] = [700, 1800, 5000].map(average);
    assert.ok(low < middle && middle < high, `${low} ${middle} ${high}`);
  });

  test("nothing that fits comes after something that does not", () => {
    const fits = feed({ totalBudget: 900 }).map(
      (card) => card.flight.price.amount + Math.min(...card.stayOptions!.map((s) => s.price.amount)) <= 990
    );
    const firstMiss = fits.indexOf(false);
    assert.ok(firstMiss > 0);
    assert.ok(fits.slice(0, 6).every(Boolean));
  });

  test("filters do what they say, and every card is valid", () => {
    assert.ok(feed({}, "beach").every((card) => card.kinds?.includes("beach")));
    assert.ok(feed({}, "weekend").every((card) => card.durationDays === 3));
    assert.ok(
      feed({ totalBudget: 1000 }, "under-budget").every(
        (card) => card.flight.price.amount + card.stay.price.amount <= 1000
      )
    );
    for (const card of feed()) assert.ok(ItineraryCardSchema.safeParse(card).success, card.id);
  });

  test("two places of one country do not follow each other at the top", () => {
    const top = feed().slice(0, 8).map((card) => card.destinationCountry);
    assert.ok(top.every((country, index) => country !== top[index + 1]), top.join(", "));
  });
});

describe("AI", () => {
  const card = buildPlaceCards(["LIS"], {
    ...DEFAULT_TRIP_BRIEF,
    timeframeMode: "exact",
    startDate: "2027-03-12",
    endDate: "2027-03-16",
  })[0];
  const keys = { deepseekApiKey: "fake-key" };
  const hotel = (name: string, price: string, rating: string) => ({
    accommodation_name: name,
    review_rating: rating,
    deals: [
      { advertiser: "Booking.com", price_per_night: "", price_per_stay: price, currency: "EUR", deal_url: "https://www.trivago.co.uk/deal" },
    ],
  });

  /** Plays DeepSeek and the public servers. */
  function fakeAi(answers: unknown[], tools: (tool: string) => unknown = () => ({})) {
    const prompts: string[] = [];
    fakeFetch((url, init) => {
      if (url.host === "api.deepseek.com") {
        prompts.push(String(init?.body));
        const content = JSON.stringify(answers[Math.min(prompts.length, answers.length) - 1]);
        return { status: 200, body: { choices: [{ message: { role: "assistant", content } }] } };
      }
      if (url.host.startsWith("geocoding")) {
        return {
          status: 200,
          body: { results: [{ latitude: 38.72, longitude: -9.14, country: "Portugal", feature_code: "PPLC" }] },
        };
      }
      const { id, method, params } = bodyOf(init);
      if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
      return { status: 200, body: { id, result: { structuredContent: tools(params.name) } } };
    });
    return prompts;
  }

  test("the chat compares hotels that were looked up and changes the trip only when asked", async () => {
    const prompts = fakeAi(
      [
        { reply: "", lookUp: { hotels: { minRating: 9 } } },
        { reply: "Here are two.", showHotels: [1, 2, 9] },
      ],
      () => ({ accommodations: [hotel("Good", "€600", "9.1"), hotel("Weak", "€300", "6.0"), hotel("Best", "€700", "9.6")] })
    );
    const answer = await chatAboutTrip({ card, keys, turns: [{ role: "user", text: "Better hotels?" }] });
    assert.equal(prompts.length, 2);
    assert.deepEqual(answer.hotels.map(({ name }) => name), ["Best", "Good"]);
    assert.equal(answer.hotels[0].price.basis, "live");
    assert.equal(answer.card, undefined);
  });

  test("a chosen hotel gets its real price, and the budget stays what it was", async () => {
    fakeAi(
      [{ lookUp: { hotels: {} } }, { reply: "Done.", change: { hotel: 1 } }],
      () => ({ accommodations: [hotel("Best", "€700", "9.6")] })
    );
    const { card: changed } = await chatAboutTrip({ card, keys, turns: [{ role: "user", text: "Take the best" }] });
    assert.ok(changed && ItineraryCardSchema.safeParse(changed).success);
    assert.equal(changed.stay.name, "Best");
    assert.equal(changed.stay.price.amount, 700);
    assert.equal(changed.estimatedTotal + changed.budgetDelta!, card.estimatedTotal + card.budgetDelta!);
  });

  test("a hotel the AI makes up cannot get into the trip", async () => {
    fakeAi([{ reply: "I booked the Grand Invented Palace.", change: { hotel: 5 }, showHotels: [5] }]);
    const answer = await chatAboutTrip({ card, keys, turns: [{ role: "user", text: "Take something nice" }] });
    assert.equal(answer.card, undefined);
    assert.deepEqual(answer.hotels, []);
  });

  test("real fares decide which of the AI's ideas are worth showing", async () => {
    const idea = (city: string, iata: string, roomNight: number) => ({ city, country: "Somewhere", iata, roomNight });
    fakeFetch((url, init) => {
      if (url.host === "api.deepseek.com") {
        const content = JSON.stringify({
          destinations: [idea("Dear", "AAA", 100), idea("No flights", "BBB", 100), idea("Good", "CCC", 180), idea("Home", "MUC", 50), { city: "Broken" }],
        });
        return { status: 200, body: { choices: [{ message: { role: "assistant", content } }] } };
      }
      const { id, method, params } = bodyOf(init);
      if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
      const fares: Record<string, number> = { AAA: 1700, CCC: 700 };
      const to = String(params.arguments.flyTo);
      const itineraries = fares[to]
        ? [flight(fares[to], ["MUC", to], ["2027-03-12T06:05:00", "2027-03-12T08:30:00"])]
        : [];
      return { status: 200, body: { id, result: { structuredContent: { currency: "EUR", itineraries } } } };
    });
    const ideas = await exploreDestinations(
      { brief: { ...DEFAULT_TRIP_BRIEF, totalBudget: 1800 }, excludeDestinations: [], count: 4, batchIndex: 0 },
      keys,
      4
    );
    assert.deepEqual(ideas.map(({ city }) => city), ["Good"]);
  });

  test("a picked hotel joins the list without price levels next to it", () => {
    const stay = { ...card.stay, name: "Real", comfortLevel: undefined, price: { ...card.stay.price, low: 500, high: 500, amount: 500, basis: "live" as const, checkedAt: "2027-01-01T00:00:00Z" } };
    const changed = withPickedHotel(card, stay);
    assert.deepEqual(changed.stayOptions?.map(({ name }) => name), ["Real"]);
  });
});

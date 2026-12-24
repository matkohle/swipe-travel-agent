import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { exploreDestinations } from "@/lib/ai/exploreDestinations";
import { guessAiProvider, moveAiKey } from "@/lib/constants/keyFields";
import { buildPlaceCards, generateDiscoverFeed } from "@/lib/demo/offlineData";
import { findLayovers } from "@/lib/layover/findLayovers";
import { LayoverRequestSchema, LayoverResponseSchema } from "@/lib/layover/types";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import { clearKiwiCache, retryPace, searchKiwi, type KiwiFlight, type KiwiSearch } from "@/lib/search/open/kiwi";
import { forgetOpenSessions } from "@/lib/search/open/mcp";
import { clearTrivagoCache, readTrivagoHotels, readTrivagoPrice } from "@/lib/search/open/trivago";
import { findKiwiFlight } from "@/lib/search/travelEngines";
import { chatAboutTrip } from "@/lib/trip/chat";
import { withPickedHotel } from "@/lib/trip/pickHotel";
import { ItineraryCardSchema, type TripBrief } from "@/types/travel";
import { fakeFetch } from "./helpers/fakeProviders";

const realFetch = globalThis.fetch;
beforeEach(() => {
  retryPace.maxMs = 0;
  retryPace.gapMs = 0;
  retryPace.pausedMs = 0;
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

  test("a search with patience outlasts several timeouts", async () => {
    let calls = 0;
    fakeFetch((_, init) => {
      const { id, method } = bodyOf(init);
      if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
      calls += 1;
      if (calls <= 5) return Object.assign(new Error("slow"), { name: "TimeoutError" });
      return { status: 200, body: { id, result: { structuredContent: { currency: "EUR", itineraries: [nonstop] } } } };
    });
    assert.equal((await searchKiwi({ ...search, patienceMs: 20_000 })).length, 1);
    assert.equal(calls, 6);
  });

  test("greets a server without sessions once, not before every try", async () => {
    const methods: string[] = [];
    fakeFetch((_, init) => {
      const { id, method } = bodyOf(init);
      methods.push(method);
      if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
      const isLate = methods.filter((name) => name === "tools/call").length > 4;
      return {
        status: 200,
        body: { id, result: { structuredContent: isLate ? { currency: "EUR", itineraries: [nonstop] } : { error: "Something went wrong." } } },
      };
    });
    await Promise.all([searchKiwi(search), searchKiwi({ ...search, from: "BER" })]);
    assert.equal(methods.filter((name) => name === "initialize").length, 1);
    assert.equal(methods.filter((name) => name === "notifications/initialized").length, 1);
  });

  test("a limit is respected by everybody and named as the reason", async () => {
    let calls = 0;
    fakeFetch((_, init) => {
      const { id, method } = bodyOf(init);
      if (method !== "tools/call") return { status: 200, body: { id, result: {} } };
      calls += 1;
      return { status: 429, body: {} };
    });
    const isLimit = (error: Error) => "reason" in error && error.reason === "limited";
    await assert.rejects(searchKiwi(search), isLimit);
    assert.equal(calls, 1);
    await assert.rejects(searchKiwi({ ...search, from: "BER" }));
    assert.equal(calls, 1, "nobody asks while the server rests");
  });

  test("nobody waits in line for a server that is down", async () => {
    fakeFetch(() => new Error("offline"));
    retryPace.gapMs = 200;
    const startedAt = Date.now();
    const routes = Array.from({ length: 60 }, (_, index) => ({ ...search, travelers: 1 + (index % 9), to: `X${index}` }));
    const answers = await Promise.allSettled(routes.map(searchKiwi));
    assert.ok(answers.every(({ status }) => status === "rejected"));
    assert.ok(Date.now() - startedAt < 4_000, `${Date.now() - startedAt} ms`);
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
  /** Answers a search with several cities from what is known for each pair. */
  const perPair =
    (answer: (search: KiwiSearch) => Promise<KiwiFlight[]>) =>
    async (search: KiwiSearch): Promise<KiwiFlight[]> => {
      const pairs = search.from.split(",").flatMap((from) => search.to.split(",").map((to) => ({ ...search, from, to })));
      const answers = await Promise.allSettled(pairs.map(answer));
      const flights = answers.flatMap((entry) => (entry.status === "fulfilled" ? entry.value : []));
      if (answers.every(({ status }) => status === "rejected")) throw new Error("no answer");
      return flights.sort((a, b) => a.price - b.price);
    };
  const fake = perPair(async ({ from, to }) => {
    if (from === "SIN" && to === "MUC") return [through];
    if (from === "SIN" && to === "MCT") return toMuscat;
    if (from === "MCT") return fromMuscat;
    throw new Error("no answer");
  });

  test("turns a long wait into days in the city, at the real extra cost", async () => {
    const result = await findLayovers(request, fake);
    assert.ok(LayoverResponseSchema.safeParse(result).success);
    assert.equal(result?.baseline.price, 317);
    const [muscat] = result!.options;
    assert.equal(muscat.stop.iata, "MCT");
    assert.equal(muscat.usualWaitHours, 15);
    const [best] = muscat.choices;
    assert.equal(best.tickets.length, 2);
    // 14 March out, 17 March on. The other pairs are too short, too long or arrive too late.
    assert.equal(best.price, 350);
    assert.equal(best.extraCost, 33);
    assert.ok(muscat.choices.every(({ hours }) => hours >= 20 && hours <= 72));
    assert.ok(result!.unpriced.length > 0, "cities without an answer are named");
  });

  test("offers different lengths of stay, each at its cheapest", async () => {
    const day = (n: number) => `2027-03-${String(n).padStart(2, "0")}`;
    const onward = [10, 11, 12].flatMap((n, index) => [
      flight(100 + index * 40, ["MCT", "MUC"], [`${day(n)}T09:00:00`, `${day(n)}T14:00:00`]),
      flight(300, ["MCT", "MUC"], [`${day(n)}T11:00:00`, `${day(n)}T16:00:00`]),
    ]);
    const result = await findLayovers(request, perPair(async ({ from, to }) => {
      if (from === "SIN" && to === "MUC") return [through];
      if (to === "MCT") return [flight(150, ["SIN", "MCT"], [`${day(9)}T01:00:00`, `${day(9)}T09:00:00`])];
      return from === "MCT" ? onward : [];
    }));
    const muscat = result!.options.find(({ stop }) => stop.iata === "MCT")!;
    assert.deepEqual(muscat.choices.map(({ hours }) => Math.round(hours / 24)), [1, 2, 3]);
    assert.deepEqual(muscat.choices.map(({ price }) => price), [250, 290, 330]);
  });

  test("asks for onward flights on the days that go with the first flight", async () => {
    const asked: string[] = [];
    const result = await findLayovers(request, perPair(async ({ from, to, departure, latestDeparture }) => {
      if (from === "SIN" && to === "MUC") return [through];
      if (to === "MCT") return [flight(150, ["SIN", "MCT"], ["2027-03-09T01:00:00", "2027-03-09T09:00:00"])];
      if (from !== "MCT") return [];
      asked.push(`${departure}..${latestDeparture}`);
      return [flight(140, ["MCT", "MUC"], ["2027-03-10T12:00:00", "2027-03-10T17:00:00"])];
    }));
    // Landing on 9 March at 9:00, a visit ends between 10 March, 3:00, and 12 March, 9:00.
    assert.deepEqual(asked, ["2027-03-10..2027-03-12"]);
    assert.equal(result!.options.find(({ stop }) => stop.iata === "MCT")?.choices[0].price, 290);
  });

  test("finds one ticket that waits long enough on the way", async () => {
    const waits: Array<KiwiSearch["waitHours"]> = [];
    const long = flight(340, ["SIN", "AUH", "MUC"], [
      "2027-03-10T10:00:00", "2027-03-10T14:00:00", "2027-03-11T09:00:00", "2027-03-11T14:00:00",
    ]);
    const short = flight(320, ["SIN", "AUH", "MUC"], [
      "2027-03-10T10:00:00", "2027-03-10T14:00:00", "2027-03-10T19:00:00", "2027-03-10T23:00:00",
    ]);
    const result = await findLayovers(request, async ({ from, to, waitHours }) => {
      if (waitHours) waits.push(waitHours);
      if (from !== "SIN" || to !== "MUC") return [];
      return waitHours ? [short, long] : [through];
    });
    assert.deepEqual(waits, [[18, 72]]);
    assert.equal(result!.options.length, 1);
    const [{ stop, choices }] = result!.options;
    assert.equal(stop.iata, "AUH");
    assert.deepEqual(choices.map(({ hours, tickets, extraCost }) => [hours, tickets.length, extraCost]), [[19, 1, 23]]);
  });

  test("tells about each city as soon as it is known", async () => {
    const seen: number[] = [];
    const result = await findLayovers(request, fake, (soFar) => {
      assert.ok(LayoverResponseSchema.safeParse(soFar).success);
      seen.push(soFar.options.length + soFar.unpriced.length);
    });
    assert.ok(seen.length > 3);
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
    assert.equal(seen.at(-1), result!.options.length + result!.unpriced.length);
  });

  test("names a city with two airports only once", async () => {
    const viaBoth = [
      flight(317, ["SIN", "DXB", "MUC"], ["2027-03-10T10:00:00", "2027-03-10T12:00:00", "2027-03-10T14:00:00", "2027-03-10T18:00:00"]),
      flight(320, ["SIN", "SHJ", "MUC"], ["2027-03-10T10:00:00", "2027-03-10T12:00:00", "2027-03-10T14:00:00", "2027-03-10T18:00:00"]),
    ];
    const result = await findLayovers(request, async ({ from, to }) =>
      from === "SIN" && to === "MUC" ? viaBoth : []
    );
    const cities = result!.unpriced.map(({ city }) => city);
    assert.deepEqual(cities, [...new Set(cities)]);
  });

  test("a city the person wishes for is always looked at", async () => {
    const asked = new Set<string>();
    await findLayovers(
      { ...request, wishedStop: { iata: "PVG", city: "Shanghai", country: "China" } },
      async (search) => {
        for (const code of search.to.split(",")) asked.add(code);
        return fake(search);
      }
    );
    assert.ok(asked.has("PVG"));
  });

  test("after two answers, every further one brings another city", async () => {
    let answers = 0;
    const citiesAfter: number[] = [];
    await findLayovers(
      request,
      async (search) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        answers += 1;
        if (search.waitHours) return [];
        if (search.from === "SIN" && search.to === "MUC") return [through];
        if (search.from === "SIN") {
          return search.to.split(",").map((code) =>
            flight(150, ["SIN", code], ["2027-03-09T01:00:00", "2027-03-09T09:00:00"])
          );
        }
        // Kiwi.com returns only the cheapest flights, which can all be on the last days.
        const day = search.latestDeparture!;
        return [flight(180, [search.from, "MUC"], [`${day}T06:00:00`, `${day}T11:00:00`])];
      },
      ({ options }) => (citiesAfter[answers] = options.length)
    );
    const needed = citiesAfter.findIndex((count) => count >= 8);
    // The way without a stop, first flights to all cities, long waits, then one per city. The
    // cities where flights change planes need one more answer for their own first flights.
    assert.ok(needed > 0 && needed <= 13, `${needed} answers for 8 cities`);
  });

  test("a phone that stops the page for minutes does not end the search", async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
    let wakeUp = () => {};
    const isAwake = new Promise<void>((resolve) => (wakeUp = resolve));
    const running = findLayovers(request, async (search) => {
      // Only the way without a stop is known when the screen goes dark.
      if (search.from !== "SIN" || search.to !== "MUC") await isAwake;
      return fake(search);
    });
    await new Promise((resolve) => setImmediate(resolve));
    // On waking up the clock jumps, and every timer that is overdue runs at once.
    context.mock.timers.tick(10 * 60_000);
    wakeUp();
    assert.equal((await running)!.options[0]?.stop.iata, "MCT");
  });

  test("a flight to another airport of the city counts for that city", async () => {
    const toDubai = flight(150, ["SIN", "SHJ"], ["2027-03-09T01:00:00", "2027-03-09T09:00:00"]);
    toDubai.outbound.segments[0].toCity = "Dubai";
    const result = await findLayovers(
      { ...request, wishedStop: { iata: "DXB", city: "Dubai", country: "UAE" } },
      async ({ from, to }) => {
        if (from === "SIN" && to === "MUC") return [through];
        if (to.includes("DXB")) return [toDubai];
        return from.includes("DXB")
          ? [flight(180, ["DXB", "MUC"], ["2027-03-10T12:00:00", "2027-03-10T17:00:00"])]
          : [];
      }
    );
    const dubai = result!.options.find(({ stop }) => stop.city === "Dubai")!;
    assert.equal(dubai.choices[0].price, 330);
    assert.equal(dubai.choices[0].tickets[0].flights[0].to, "SHJ");
  });

  test("what was found stays even if most searches get no answer", async () => {
    let isFirst = true;
    const wish = { iata: "MCT", city: "Muscat", country: "Oman" };
    const result = await findLayovers({ ...request, wishedStop: wish }, async (search) => {
      if (search.from === "SIN" && search.to === "MUC") return [through];
      if (search.from === "SIN" && !isFirst) throw new Error("no answer");
      isFirst = false;
      return fake(search);
    });
    assert.ok(LayoverResponseSchema.safeParse(result).success);
    assert.equal(result!.options[0]?.stop.iata, "MCT");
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

  const EMPTY = "an empty answer";

  /** Plays DeepSeek and the public servers. */
  function fakeAi(
    answers: unknown[],
    tools: (tool: string, args: Record<string, unknown>) => unknown = () => ({})
  ) {
    const prompts: string[] = [];
    fakeFetch((url, init) => {
      if (url.host === "api.deepseek.com") {
        prompts.push(String(init?.body));
        const answer = answers[Math.min(prompts.length, answers.length) - 1];
        const content = answer === EMPTY ? "" : JSON.stringify(answer);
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
      return { status: 200, body: { id, result: { structuredContent: tools(params.name, params.arguments) } } };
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

  test("other hotels are looked up even if the model only offers the short list", async () => {
    const prompts = fakeAi(
      [{ reply: "I can only show what is listed.", showHotels: [1] }, { reply: "One moment." }],
      () => ({ accommodations: [hotel("New", "€500", "9.0"), hotel("Newer", "€400", "8.0")] })
    );
    const answer = await chatAboutTrip({ card, keys, turns: [{ role: "user", text: "Zeig mir bessere Hotels" }] });
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /Drift has just searched/);
    assert.deepEqual(answer.hotels.map(({ name }) => name), ["New", "Newer"]);
  });

  test("a question about the place needs no search", async () => {
    const prompts = fakeAi([{ reply: "About 15 degrees." }]);
    const answer = await chatAboutTrip({ card, keys, turns: [{ role: "user", text: "How warm is it in March?" }] });
    assert.equal(prompts.length, 1);
    assert.deepEqual(answer.hotels, []);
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

  const nextDates = { change: { hotel: 1, nights: 2 }, reply: "I switched you to Best, 700 EUR." };
  const ask = (text: string) => chatAboutTrip({ card, keys, turns: [{ role: "user", text }] });

  test("after a change of dates the reply is written from the result", async () => {
    const oldEnd = card.resolvedEndDate;
    const prompts = fakeAi(
      [{ lookUp: { hotels: {} } }, nextDates, { reply: "Best has no price then, so it is Other." }],
      (tool, args) => {
        if (tool === "search-flight") return { currency: "EUR", itineraries: [] };
        const isOldStay = JSON.stringify(args).includes(oldEnd);
        return { accommodations: [isOldStay ? hotel("Best", "€700", "9.6") : hotel("Other", "€300", "8.0")] };
      }
    );
    const answer = await ask("Take the best and make it two nights");
    assert.equal(answer.card?.durationDays, 2);
    assert.notEqual(answer.card?.stay.name, "Best");
    assert.equal(answer.reply, "Best has no price then, so it is Other.");
    assert.match(prompts.at(-1)!, /found no price for\W+Best/);
    assert.ok(prompts.at(-1)!.includes(answer.card!.stay.name), "names the hotel that is in the trip now");
  });

  test("a wanted hotel is kept for new dates although many are rated better", async () => {
    const many = Array.from({ length: 20 }, (_, index) => hotel(`Top ${index}`, "€900", "9.9"));
    const prompts = fakeAi([{ lookUp: { hotels: {} } }, nextDates, { reply: "Done." }], (tool) =>
      tool === "search-flight"
        ? { currency: "EUR", itineraries: [] }
        : { accommodations: prompts.length < 2 ? [hotel("Best", "€700", "6.0")] : [...many, hotel("Best", "€350", "6.0")] }
    );
    const answer = await ask("Take the best and make it two nights");
    assert.equal(answer.card?.stay.name, "Best");
    assert.equal(answer.card?.stay.price.amount, 350);
    assert.doesNotMatch(prompts.at(-1)!, /found no price for/);
  });

  test("a flight search that nobody answers is not called 'no flight'", async () => {
    const lookUp = { lookUp: { nonstopFlight: true } };
    const silent = fakeAi([lookUp, { reply: "I could not check." }], () => ({ error: "Something went wrong." }));
    await ask("Is there a nonstop flight?");
    assert.match(silent[1], /search for nonstop flights/);
    assert.match(silent[1], /Never say that there is none/);
    assert.doesNotMatch(silent[1], /none found for these dates/);

    clearKiwiCache();
    const empty = fakeAi([lookUp, { reply: "There is none." }], () => ({ currency: "EUR", itineraries: [] }));
    await ask("Is there a nonstop flight?");
    assert.match(empty[1], /none found for these dates/);
  });

  test("an empty answer of the AI is asked for once more, but not forever", async () => {
    const once = fakeAi([EMPTY, { reply: "Mild." }]);
    assert.equal((await ask("How warm is it?")).reply, "Mild.");
    assert.equal(once.length, 2);

    const always = fakeAi([EMPTY]);
    await assert.rejects(ask("How warm is it?"));
    assert.equal(always.length, 2);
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

test("an AI key in the wrong field is recognised by how it begins", () => {
  assert.equal(guessAiProvider(" sk-0123456789abcdef"), "deepseek");
  assert.equal(guessAiProvider("AIzaFakeFakeFake"), "gemini");
  assert.equal(guessAiProvider("something else"), null);
});

test("a whole AI key moves to its own field and leaves the other key alone", () => {
  const deepseek = "sk-localtest-not-a-real-key";
  assert.deepEqual(
    moveAiKey({ geminiApiKey: deepseek }, "geminiApiKey", "AIzaOldKeyOldKeyOldKey"),
    { keys: { geminiApiKey: "AIzaOldKeyOldKeyOldKey", deepseekApiKey: deepseek }, provider: "deepseek" }
  );
  assert.equal(moveAiKey({ geminiApiKey: "sk-" }, "geminiApiKey"), null, "still being typed");
  assert.equal(moveAiKey({ deepseekApiKey: deepseek }, "deepseekApiKey"), null);
  assert.equal(moveAiKey({ serpApiKey: deepseek }, "serpApiKey"), null);
});

import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { buildGoogleFlightsTfsUrl } from "@/lib/booking/googleFlightsTfs";
import {
  classifyHttpFailure,
  describeProviderError,
  type TravelProviderError,
} from "@/lib/search/providers/errors";
import {
  buildFlightSearchUrl,
  isReasonableFlight,
  parseFlightOffers,
  resolveFlightBooking,
  searchFlight,
} from "@/lib/search/providers/googleFlights";
import {
  SearchSession,
  clearProviderCache,
} from "@/lib/search/providers/session";
import {
  parseAirbnbStays,
  parseHotelStays,
  searchStays,
} from "@/lib/search/providers/stays";
import { retryPace } from "@/lib/search/open/kiwi";
import { maxReasonableFlightMinutes } from "@/lib/search/geo";
import {
  findLiveFlight,
  resolveEffectiveTravelKeys,
} from "@/lib/search/travelEngines";
import type { FlightSearchSpec } from "@/types/travel";
import { fakeFetch, fixture } from "./helpers/fakeProviders";

retryPace.maxMs = 0;
retryPace.gapMs = 0;

/** Calls that use up someone's searches. Kiwi.com, asked afterwards, is free. */
const paid = (calls: Array<{ url: URL }>) =>
  calls.filter(({ url }) => url.host !== "mcp.kiwi.com").length;

const leg = (originIata: string, destinationIata: string, date: string) => ({
  originIata,
  destinationIata,
  date,
});
const base = { travelers: 1, currency: "EUR" as const };
const roundTrip: FlightSearchSpec = {
  ...base,
  tripType: "round-trip",
  legs: [leg("ZRH", "SIN", "2027-03-01"), leg("SIN", "ZRH", "2027-03-15")],
};
const oneWay: FlightSearchSpec = {
  ...base,
  tripType: "one-way",
  legs: [leg("ZRH", "SIN", "2027-03-01")],
};
const multiCity: FlightSearchSpec = {
  ...base,
  tripType: "multi-city",
  legs: [
    leg("ZRH", "IST", "2027-03-01"),
    leg("IST", "SIN", "2027-03-04"),
    leg("SIN", "ZRH", "2027-03-15"),
  ],
};
const stay = {
  city: "Istanbul",
  country: "Turkey",
  checkIn: "2027-03-01",
  checkOut: "2027-03-04",
  nights: 3,
  travelers: 1,
  currency: "EUR" as const,
};
const empty = fixture("synthetic/serpapi-empty");

beforeEach(() => clearProviderCache());

describe("provider errors", () => {
  test("real 401 responses are recognised as a bad key", () => {
    for (const [provider, name] of [
      ["serpapi", "live/serpapi-flights-401-bad-key"],
      ["searchapi", "live/searchapi-flights-401-bad-key"],
      ["apify", "live/apify-airbnb-401-bad-token"],
    ] as const) {
      const { status, body } = fixture(name);
      const error = classifyHttpFailure(provider, status, body);
      assert.equal(error.kind, "invalid-key");
      assert.match(describeProviderError(error, "flights"), /did not accept/);
    }
  });

  test("429 separates an empty account from a temporary limit", () => {
    const { status, body } = fixture("synthetic/serpapi-429-out-of-searches");
    assert.equal(classifyHttpFailure("serpapi", status, body).kind, "quota");
    assert.equal(
      classifyHttpFailure("serpapi", 429, { error: "Too many requests" }).kind,
      "rate-limit"
    );
  });

  test("a bad key is tried once and reported", async () => {
    const calls = fakeFetch(() => fixture("live/serpapi-flights-401-bad-key"));
    const session = new SearchSession();
    const keys = resolveEffectiveTravelKeys({ serpApiKey: "k" });
    assert.equal(await findLiveFlight(session, keys, roundTrip), null);
    assert.equal(paid(calls), 1);
    assert.match(session.issues[0], /SerpApi did not accept the API key/);
    // Later lookups in the same search do not call the provider again.
    await findLiveFlight(session, keys, oneWay);
    assert.equal(paid(calls), 1);
  });

  test("temporary failures are retried once; timeouts are not", async () => {
    let calls = fakeFetch(() => fixture("synthetic/serpapi-503"));
    await assert.rejects(
      searchFlight(new SearchSession(), "serpapi", "k", roundTrip),
      { kind: "provider-down" }
    );
    assert.equal(calls.length, 2);

    calls = fakeFetch(() => new DOMException("late", "TimeoutError"));
    await assert.rejects(
      searchFlight(new SearchSession(), "serpapi", "k", roundTrip),
      { kind: "timeout" }
    );
    assert.equal(calls.length, 1);
  });

  test("no results is its own error and does not try the other provider", async () => {
    const calls = fakeFetch(() => empty);
    const session = new SearchSession();
    const keys = resolveEffectiveTravelKeys({
      serpApiKey: "k",
      searchApiKey: "k2",
    });
    assert.equal(await findLiveFlight(session, keys, roundTrip), null);
    assert.equal(paid(calls), 1);
    assert.match(session.issues[0], /found no suitable flights/);
  });

  test("a failed provider falls back to the other one", async () => {
    fakeFetch((url) =>
      url.host === "serpapi.com"
        ? fixture("synthetic/serpapi-429-out-of-searches")
        : fixture("synthetic/searchapi-round-trip-outbound")
    );
    const session = new SearchSession();
    const offer = await findLiveFlight(
      session,
      resolveEffectiveTravelKeys({ serpApiKey: "k", searchApiKey: "k2" }),
      roundTrip
    );
    assert.equal(offer?.engine, "searchapi");
    assert.match(session.issues[0], /no searches left/);
  });
});

describe("search budget and cache", () => {
  test("identical searches share one call, at once and later", async () => {
    const calls = fakeFetch(() =>
      fixture("synthetic/serpapi-round-trip-outbound")
    );
    const session = new SearchSession();
    await Promise.all([
      searchFlight(session, "serpapi", "k", roundTrip),
      searchFlight(session, "serpapi", "k", roundTrip),
    ]);
    await searchFlight(session, "serpapi", "k", roundTrip);
    assert.equal(calls.length, 1);
    assert.equal(session.callsUsed, 1);
  });

  test("cached results are not shared between accounts", async () => {
    const calls = fakeFetch(() =>
      fixture("synthetic/serpapi-round-trip-outbound")
    );
    await searchFlight(new SearchSession(), "serpapi", "k1", roundTrip);
    await searchFlight(new SearchSession(), "serpapi", "k2", roundTrip);
    assert.equal(calls.length, 2);
  });

  test("the call limit is hard, retries included", async () => {
    const calls = fakeFetch(() => fixture("synthetic/serpapi-503"));
    const session = new SearchSession({ maxCalls: 1 });
    await assert.rejects(searchFlight(session, "serpapi", "k", roundTrip));
    await assert.rejects(searchFlight(session, "serpapi", "k", oneWay), {
      kind: "call-limit",
    });
    assert.equal(calls.length, 1);
  });
});

describe("flights", () => {
  test("each provider gets its own parameter names", () => {
    const serp = new URL(buildFlightSearchUrl("serpapi", multiCity)).searchParams;
    assert.equal(serp.get("type"), "3");
    assert.equal(serp.get("stops"), "2");
    assert.deepEqual(JSON.parse(serp.get("multi_city_json") ?? "")[1], {
      departure_id: "IST",
      arrival_id: "SIN",
      date: "2027-03-04",
    });

    const search = new URL(buildFlightSearchUrl("searchapi", multiCity))
      .searchParams;
    assert.equal(search.get("flight_type"), "multi_city");
    assert.equal(search.get("stops"), "one_stop_or_fewer");
    assert.equal(
      JSON.parse(search.get("multi_city_json") ?? "")[1].outbound_date,
      "2027-03-04"
    );

    const single = new URL(buildFlightSearchUrl("serpapi", oneWay)).searchParams;
    assert.equal(single.get("type"), "2");
    assert.equal(single.has("return_date"), false);
  });

  test("the cheapest acceptable flight wins for both providers", () => {
    for (const engine of ["serpapi", "searchapi"] as const) {
      const offers = parseFlightOffers(
        fixture(`synthetic/${engine}-round-trip-outbound`).body,
        engine,
        roundTrip
      );
      // 589 has a 6h layover and 655 has two stops: both must be rejected.
      assert.deepEqual(offers.map((offer) => offer.price), [742, 918]);
      assert.equal(offers[0].bookingLookup?.tokenKind, "departure");
      assert.match(offers[0].departureTime ?? "", /^2027-03-01 \d\d:\d\d$/);
    }
  });

  test("the time limit grows with distance, the layover rule does not", () => {
    const sydney = maxReasonableFlightMinutes("ZRH", "SYD");
    assert.equal(maxReasonableFlightMinutes("ZRH", "LIS"), 960);
    const flight = { stops: 1, totalMinutes: 1380, maxTotalMinutes: sydney };
    assert.equal(isReasonableFlight({ ...flight, maxLayoverMinutes: 120 }), true);
    assert.equal(isReasonableFlight({ ...flight, maxLayoverMinutes: 241 }), false);
  });

  test("a round-trip fare leads to a real booking link", async () => {
    const calls = fakeFetch((url) =>
      url.searchParams.has("booking_token")
        ? fixture("synthetic/serpapi-booking-options")
        : url.searchParams.has("departure_token")
          ? fixture("synthetic/serpapi-round-trip-return")
          : fixture("synthetic/serpapi-round-trip-outbound")
    );
    const session = new SearchSession();
    const offer = await searchFlight(session, "serpapi", "k", roundTrip);
    assert.ok(offer.bookingLookup);
    const booking = await resolveFlightBooking(session, "k", offer.bookingLookup);
    assert.equal(calls.length, 3);
    assert.equal(booking.separateTickets, false);
    assert.equal(booking.options[0].url, "https://www.google.com/travel/clk/f");
    assert.equal(booking.options[0].postData, "u=SYNTHETIC_SERP_AIRLINE");
  });

  test("separate tickets are returned as a pair and flagged", async () => {
    fakeFetch(() => fixture("synthetic/serpapi-booking-options-separate"));
    const booking = await resolveFlightBooking(new SearchSession(), "k", {
      provider: "serpapi",
      tokenKind: "booking",
      token: "t",
      search: roundTrip,
    });
    assert.equal(booking.separateTickets, true);
    assert.deepEqual(booking.options.map((option) => option.price), [352, 379]);
  });

  test("Google Flights links encode every trip type", () => {
    const decode = (search: FlightSearchSpec) => {
      const url = new URL(buildGoogleFlightsTfsUrl(search) ?? "");
      assert.equal(url.pathname, "/travel/flights/search");
      return Buffer.from(url.searchParams.get("tfs") ?? "", "base64url");
    };
    // The payload ends with field 19 (tag 0x98 0x01) and the trip type.
    assert.deepEqual([...decode(roundTrip).subarray(-3)], [0x98, 0x01, 1]);
    assert.deepEqual([...decode(oneWay).subarray(-3)], [0x98, 0x01, 2]);
    assert.deepEqual([...decode(multiCity).subarray(-3)], [0x98, 0x01, 3]);
    assert.equal(decode(multiCity).toString("latin1").split("2027-").length, 4);
  });
});

describe("stays", () => {
  test("hotel prices are read from both providers", () => {
    for (const [engine, lowest] of [
      ["serpapi", 117],
      ["searchapi", 141],
    ] as const) {
      const stays = parseHotelStays(
        fixture(`synthetic/${engine}-hotels-ist`).body,
        engine,
        stay
      );
      const cheapest = stays.sort((a, b) => a.totalPrice - b.totalPrice)[0];
      assert.equal(cheapest.totalPrice, lowest);
      assert.equal(cheapest.nightlyRate, lowest / 3);
    }
  });

  test("an Airbnb whole-stay price is not multiplied by the nights", () => {
    for (const engine of ["serpapi", "searchapi"] as const) {
      const stays = parseAirbnbStays(
        fixture(`synthetic/${engine}-airbnb-ist`).body,
        engine,
        stay
      );
      const cheapest = stays.sort((a, b) => a.totalPrice - b.totalPrice)[0];
      assert.equal(cheapest.totalPrice, 84);
      assert.equal(cheapest.nightlyRate, 28);
      assert.match(cheapest.directListingUrl ?? "", /airbnb\.com\/rooms\/\d+/);
    }
  });

  test("three hotels are enough: no second search", async () => {
    const calls = fakeFetch(() => fixture("synthetic/serpapi-hotels-ist"));
    const stays = await searchStays(new SearchSession(), "serpapi", "k", stay);
    assert.equal(stays.length, 3);
    assert.equal(calls.length, 1);
  });

  test("Apify receives the date fields its actor understands", async () => {
    const calls = fakeFetch(() => ({ status: 200, body: [] }));
    await assert.rejects(
      searchStays(new SearchSession(), "apify", "k", stay),
      (error: TravelProviderError) => error.kind === "no-results"
    );
    const body = JSON.parse(String(calls[0].init?.body));
    assert.equal(body.check_in, "2027-03-01");
    assert.equal(body.check_out, "2027-03-04");
  });
});

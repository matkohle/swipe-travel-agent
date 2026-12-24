import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { LayoverSearchError, searchLayovers } from "@/lib/layover/searchLayovers";
import type { LayoverRequest, LayoverResponse } from "@/lib/layover/types";
import { clearKiwiCache, retryPace } from "@/lib/search/open/kiwi";
import { forgetOpenSessions } from "@/lib/search/open/mcp";

const realFetch = globalThis.fetch;
beforeEach(() => {
  Object.assign(retryPace, { maxMs: 0, gapMs: 0, pausedMs: 0 });
  clearKiwiCache();
  forgetOpenSessions();
});
afterEach(() => {
  globalThis.fetch = realFetch;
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

const flight = (from: string, to: string, day: string, price: number) => ({
  price,
  bookingUrl: "https://www.kiwi.com/deep",
  outbound: {
    departureTime: `${day}T09:00:00`,
    arrivalTime: `${day}T15:00:00`,
    durationSeconds: 6 * 3600,
    stops: 0,
    route: [from, to],
    segments: [
      { from, to, toCity: to, toCountry: "X", departureTime: `${day}T09:00:00`, arrivalTime: `${day}T15:00:00`, carrierName: "Test Air" },
    ],
  },
});

/** Plays Kiwi.com and the Drift server, and notes who was asked. */
function fakeNetwork(kiwi: "answers" | "blocked" | "refuses", drift: string[] = []) {
  const asked = { kiwi: 0, drift: 0 };
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    if (String(input) === "/api/layovers") {
      asked.drift += 1;
      return new Response(drift.join("\n"), { headers: { "Content-Type": "application/x-ndjson" } });
    }
    asked.kiwi += 1;
    if (kiwi === "blocked") throw new TypeError("Failed to fetch");
    const { id, method, params } = JSON.parse(String(init?.body));
    if (method !== "tools/call") return Response.json({ id, result: {} });
    if (kiwi === "refuses") return Response.json({ id, result: { structuredContent: { error: "Something went wrong." } } });
    const { flyFrom, flyTo } = params.arguments as { flyFrom: string; flyTo: string };
    const itineraries =
      flyFrom === "SIN" && flyTo === "MUC"
        ? [flight("SIN", "MUC", "2027-03-09", 500)]
        : flyFrom === "SIN"
          ? flyTo.split(",").map((to) => flight("SIN", to, "2027-03-09", 150))
          : flyFrom.split(",").map((from) => flight(from, "MUC", "2027-03-11", 200));
    return Response.json({ id, result: { structuredContent: { currency: "EUR", itineraries } } });
  }) as typeof fetch;
  return asked;
}

const run = async (signal = new AbortController().signal) => {
  const updates: Array<{ result: LayoverResponse; isDone: boolean }> = [];
  await searchLayovers(request, signal, (result, isDone) => updates.push({ result, isDone }));
  return updates;
};

describe("a layover search in the browser", () => {
  test("asks Kiwi.com itself and leaves the Drift server alone", async () => {
    const asked = fakeNetwork("answers");
    const updates = await run();
    assert.equal(asked.drift, 0);
    assert.ok(updates.length > 1 && updates.slice(0, -1).every(({ isDone }) => !isDone));
    const last = updates.at(-1)!;
    assert.ok(last.isDone);
    assert.ok(last.result.options.length >= 8);
    assert.equal(last.result.options[0].choices[0].extraCost, 350 - 500);
  });

  test("lets the Drift server ask if the browser cannot reach Kiwi.com", async () => {
    fakeNetwork("answers");
    const { result } = (await run()).at(-1)!;
    forgetOpenSessions();
    const asked = fakeNetwork("blocked", [
      JSON.stringify({ result: { ...result, options: [] }, isDone: false }),
      JSON.stringify({ result, isDone: true }),
    ]);
    const updates = await run();
    assert.deepEqual([asked.kiwi, asked.drift], [3, 1]);
    assert.deepEqual(updates.map(({ isDone }) => isDone), [false, true]);
  });

  test("keeps what the server found when the connection keeps ending early", async () => {
    fakeNetwork("answers");
    const { result } = (await run()).at(-1)!;
    forgetOpenSessions();
    const asked = fakeNetwork("blocked", [JSON.stringify({ result, isDone: false })]);
    const updates = await run();
    assert.equal(asked.drift, 3);
    assert.deepEqual(updates.map(({ isDone }) => isDone), [false, false, false, true]);
    assert.equal(updates.at(-1)!.result.options.length, result.options.length);
  });

  test("asks the server again when a locked phone cut the connection", async () => {
    fakeNetwork("answers");
    const { result } = (await run()).at(-1)!;
    const lines = (options: number, isDone: boolean) =>
      JSON.stringify({ result: { ...result, options: result.options.slice(0, options) }, isDone });
    forgetOpenSessions();
    fakeNetwork("blocked");
    const blocked = globalThis.fetch;
    const answers = [[lines(0, false), lines(2, false)], [lines(0, false), lines(5, true)]];
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) =>
      args[0] === "/api/layovers"
        ? new Response(answers.shift()!.join("\n"))
        : blocked(...args)) as typeof fetch;
    const updates = await run();
    assert.deepEqual(updates.map((update) => update.result.options.length), [0, 2, 2, 5]);
    assert.deepEqual(updates.map(({ isDone }) => isDone), [false, false, false, true]);
  });

  test("one lost connection at the start does not hand the search to the server", async () => {
    const asked = fakeNetwork("answers");
    const answer = globalThis.fetch;
    let isFirst = true;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (isFirst) {
        isFirst = false;
        throw new TypeError("Load failed");
      }
      return answer(...args);
    }) as typeof fetch;
    assert.ok((await run()).at(-1)!.isDone);
    assert.equal(asked.drift, 0);
  });

  test("says that Kiwi.com does not answer, without asking the server as well", async () => {
    const asked = fakeNetwork("refuses");
    await assert.rejects(run(), (error: Error) => error instanceof LayoverSearchError && /not answering/.test(error.message));
    assert.equal(asked.drift, 0);
  });

  test("goes on after the phone stopped the page, although the time is long over", async (context) => {
    const realNow = Date.now;
    let standstillMs = 0;
    context.mock.method(Date, "now", () => realNow() + standstillMs);
    fakeNetwork("answers");
    const answer = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      calls += 1;
      // After the first answers the screen goes dark, and open requests are lost.
      if (calls === 6) standstillMs = 5 * 60_000;
      if (calls >= 6 && calls < 9) throw new TypeError("Load failed");
      return answer(...args);
    }) as typeof fetch;
    const { result, isDone } = (await run()).at(-1)!;
    assert.ok(isDone);
    assert.ok(result.options.length >= 8, `${result.options.length} cities`);
  });

  test("stops asking once the person went back", async () => {
    const asked = fakeNetwork("refuses");
    retryPace.maxMs = 5;
    const abort = new AbortController();
    const search = run(abort.signal).catch(() => []);
    await new Promise((resolve) => setTimeout(resolve, 60));
    abort.abort();
    await search;
    const before = asked.kiwi;
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.ok(asked.kiwi - before <= 4, `${asked.kiwi - before} more`);
  });

  test("the same search can start again right after it was stopped", async () => {
    fakeNetwork("refuses");
    retryPace.maxMs = 5;
    const abort = new AbortController();
    void run(abort.signal).catch(() => []);
    await new Promise((resolve) => setTimeout(resolve, 30));
    abort.abort();
    fakeNetwork("answers");
    assert.ok((await run()).at(-1)!.isDone);
  });
});

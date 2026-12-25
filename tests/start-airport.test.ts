import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";
import { GET } from "@/app/api/nearest-airport/route";
import { AIRPORTS } from "@/lib/constants/airports";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { nearestAirport } from "@/lib/preferences/nearbyAirports";
import { guessStartAirport } from "@/lib/preferences/startAirport";

afterEach(() => mock.restoreAll());

describe("the airport to start from", () => {
  test("is the closest one", () => {
    const near = (lat: number, lon: number) => nearestAirport({ lat, lon })?.iata;
    assert.equal(near(52.4, 13.06), "BER"); // Potsdam
    assert.equal(near(50.94, 6.96), "FRA"); // Cologne
    assert.equal(near(31.3, 120.6), "PVG"); // Suzhou
    assert.equal(near(-36.8, 174.7), "AKL");
  });

  test("every airport in the list can be found", () => {
    for (const { iata } of AIRPORTS) {
      assert.equal(nearestAirport(AIRPORT_COORDINATES[iata])?.iata, iata);
    }
  });

  test("no place, no airport", () => {
    for (const lat of [Number.NaN, 91, Infinity]) {
      assert.equal(nearestAirport({ lat, lon: 10 }), null);
    }
  });

  test("the server takes the place from the request, or says that it does not know", async () => {
    const ask = async (headers: Record<string, string>) =>
      (await GET(new Request("https://drift.test/api/nearest-airport", { headers })).json()).iata;
    const place = { "x-vercel-ip-latitude": "53.55", "x-vercel-ip-longitude": "9.99" };
    assert.equal(await ask(place), "HAM");
    assert.equal(await ask({}), null);
    assert.equal(await ask({ ...place, "x-vercel-ip-latitude": "" }), null);
    assert.equal(await ask({ ...place, "x-vercel-ip-latitude": "north" }), null);
  });

  test("the time zone helps if the address says nothing", async () => {
    mock.method(Intl.DateTimeFormat.prototype, "resolvedOptions", () => ({
      timeZone: "Europe/Vienna",
    }));
    for (const answer of [{ iata: null }, { iata: "XXX" }, "nonsense"]) {
      mock.method(globalThis, "fetch", async () => Response.json(answer));
      assert.equal((await guessStartAirport()).iata, "VIE");
    }
    mock.method(globalThis, "fetch", async () => {
      throw new TypeError("no connection");
    });
    assert.equal((await guessStartAirport()).iata, "VIE");
    mock.method(globalThis, "fetch", async () => Response.json({ iata: "BER" }));
    assert.equal((await guessStartAirport()).iata, "BER");
  });
});

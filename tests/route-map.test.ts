import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { fitMap, greatCircle, placeLabels } from "@/lib/layover/routeMap";
import { greatCircleKm } from "@/lib/search/geo";

const { MUC, BKK, IST, DXB, DOH, AUH, HND, JFK } = AIRPORT_COORDINATES;
const size = { width: 1000, height: 330 };
const padding = { x: 90, y: 62 };

describe("route map", () => {
  test("follows the shortest way and starts and ends at the airports", () => {
    const way = greatCircle(MUC, BKK);
    assert.ok(Math.abs(way[0].lat - MUC.lat) < 1e-6 && Math.abs(way.at(-1)!.lon - BKK.lon) < 1e-6);
    const length = way.slice(1).reduce((sum, place, index) => sum + greatCircleKm(way[index], place), 0);
    assert.ok(Math.abs(length - greatCircleKm(MUC, BKK)) < 1);
  });

  test("shows every place inside the frame, west on the left and north on top", () => {
    const places = [MUC, BKK, IST, DXB];
    const project = fitMap(places, size, padding);
    for (const { x, y } of places.map(project)) {
      assert.ok(x >= padding.x - 1 && x <= size.width - padding.x + 1, `x ${x}`);
      assert.ok(y >= padding.y - 1 && y <= size.height - padding.y + 1, `y ${y}`);
    }
    assert.ok(project(MUC).x < project(BKK).x);
    assert.ok(project(MUC).y < project(BKK).y);
  });

  test("does not tear a route across the Pacific apart", () => {
    const way = greatCircle(HND, JFK);
    const points = way.map(fitMap(way, size, padding));
    for (const [index, { x }] of points.slice(1).entries()) {
      assert.ok(Math.abs(x - points[index].x) < 120, "no jump from one edge to the other");
    }
  });

  test("two airports at the same place do not break it", () => {
    assert.equal(greatCircle(MUC, MUC).length, 2);
    const { x, y } = fitMap([MUC, MUC], size, padding)(MUC);
    assert.deepEqual([x, y], [500, 165]);
  });

  test("labels of neighbouring cities do not cover each other", () => {
    const project = fitMap([MUC, BKK], size, padding);
    const width = 130;
    const places = placeLabels([MUC, BKK, DXB, DOH, AUH, IST].map((at) => ({ at: project(at), width })), size);
    for (const [index, a] of places.entries()) {
      assert.ok(a.x - width / 2 >= 0 && a.x + width / 2 <= size.width && a.y > 15 && a.y < size.height - 15);
      for (const b of places.slice(index + 1)) {
        assert.ok(Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= 30, "covered");
      }
    }
  });

  test("a label at the edge stays inside", () => {
    const [{ x }] = placeLabels([{ at: { x: 4, y: 100 }, width: 120 }], size);
    assert.ok(x >= 60);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { geoPath } from "d3-geo";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  amountAt,
  fitView,
  keepInFrame,
  nearestShare,
  onScreen,
  pickVisible,
  project,
  projectionAround,
  shareOf,
  zoomAt,
} from "@/lib/map/view";

const { MUC, BKK, IST, DXB, HND, JFK } = AIRPORT_COORDINATES;
const size = { width: 1000, height: 600 };
const inset = { top: 60, right: 300, bottom: 40, left: 50 };

describe("map view", () => {
  test("shows every place in the part that no panel covers, west on the left, north on top", () => {
    const projection = projectionAround(MUC.lon);
    const points = [MUC, BKK, IST, DXB].map((at) => project(projection, at));
    const view = fitView(points, size, inset);
    const [muc, bkk, ...others] = points.map((point) => onScreen(point, view));
    for (const { x, y } of [muc, bkk, ...others]) {
      assert.ok(x >= inset.left - 1 && x <= size.width - inset.right + 1, `x ${x}`);
      assert.ok(y >= inset.top - 1 && y <= size.height - inset.bottom + 1, `y ${y}`);
    }
    assert.ok(muc.x < bkk.x && muc.y < bkk.y);
  });

  test("one place alone or none at all does not break it", () => {
    const projection = projectionAround(MUC.lon);
    const alone = fitView([project(projection, MUC)], size, inset);
    const { x, y } = onScreen(project(projection, MUC), alone);
    assert.deepEqual([Math.round(x), Math.round(y)], [375, 310]);
    assert.ok(Number.isFinite(fitView([], size, inset).x));
  });

  test("a route across the Pacific is drawn in one piece", () => {
    const path = geoPath(projectionAround(HND.lon))({
      type: "LineString",
      coordinates: [HND, JFK].map(({ lat, lon }) => [lon, lat]),
    });
    assert.equal(path?.match(/M/g)?.length, 1);
  });

  test("zooming keeps the point under the finger and stays within its limits", () => {
    const finger = { x: 320, y: 210 };
    const before = { x: 100, y: 50, zoom: 1 };
    const after = zoomAt(before, 1.8, finger);
    const place = { x: finger.x - before.x, y: finger.y - before.y };
    const { x, y } = onScreen(place, after);
    assert.ok(Math.abs(x - finger.x) < 1e-6 && Math.abs(y - finger.y) < 1e-6);
    assert.equal(zoomAt(before, 1000, finger).zoom, MAX_ZOOM);
    assert.equal(zoomAt(before, 0.0001, finger).zoom, MIN_ZOOM);
  });

  test("nobody can push the world out of the frame", () => {
    const pushed = keepInFrame({ x: 1e6, y: -1e6, zoom: 0.5 }, size);
    const { x, y } = onScreen({ x: 0, y: 0 }, pushed);
    assert.ok(Math.abs(x) < 3000 && Math.abs(y) < 3000);
  });

  test("labels do not cover each other, and the first one wins", () => {
    const box = (x: number) => ({ x, y: 0, width: 100, height: 30 });
    const pins = [
      { id: "a", box: box(0) },
      { id: "b", box: box(60) },
      { id: "c", box: box(110) },
    ];
    assert.deepEqual([...pickVisible(pins)], ["a", "c"]);
    assert.deepEqual([...pickVisible(pins, [box(0)])], ["c"]);
  });

  test("a few far places do not decide what is shown first", () => {
    const places = [900, 100, 9000, 300].map((km) => ({ km }));
    assert.deepEqual(nearestShare(places, 0.75).map(({ km }) => km), [100, 300, 900]);
    assert.equal(nearestShare([{ km: 5 }], 0.1).length, 1);
  });

  test("the budget slider goes there and back", () => {
    for (const amount of [200, 640, 1500, 5000]) {
      assert.equal(amountAt(shareOf(amount, 200, 5000), 200, 5000), amount);
    }
    assert.equal(shareOf(50, 200, 5000), 0);
    assert.equal(shareOf(9000, 200, 5000), 1);
  });

  test("the country outlines are there and hold no Antarctica", () => {
    const world = JSON.parse(readFileSync("public/map/countries.json", "utf8"));
    const { geometries } = world.objects.countries;
    assert.ok(geometries.length > 200);
    assert.ok(!geometries.some(({ id }: { id?: string }) => id === "010"));
  });
});

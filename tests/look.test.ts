import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_ROOM_COLOR, START_COLORS, placeColor } from "@/lib/constants/images";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import {
  composite,
  contrastRatio,
  parseColor,
  themeVars,
} from "../.agents/skills/apple-design/scripts/contrast.mjs";

type Rgb = { r: number; g: number; b: number; a: number };

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** The same as `oklch(from color L min(c, C) h)` in globals.css. */
function placeFill(hex: string, lightness: number, maxChroma: number): Rgb {
  const { r, g, b } = parseColor(hex);
  const [lr, lg, lb] = [r, g, b].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const scale = Math.min(1, maxChroma / Math.hypot(A, B));
  const [x, y] = [A * scale, B * scale];
  const [L, M, S] = [
    lightness + 0.3963377774 * x + 0.2158037573 * y,
    lightness - 0.1055613458 * x - 0.0638541728 * y,
    lightness - 0.0894841775 * x - 1.291485548 * y,
  ].map((v) => v ** 3);
  const [R, G, Bl] = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((v) => 255 * toGamma(Math.min(1, Math.max(0, v))));
  return { r: R, g: G, b: Bl, a: 1 };
}

test("ink stays readable on the colour of every place, light and dark", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const colors = [
    DEFAULT_ROOM_COLOR,
    ...START_COLORS,
    ...generateOfflineBatch({
      brief: DEFAULT_TRIP_BRIEF,
      excludeDestinations: [],
      count: 100,
      batchIndex: 0,
    }).itineraries.map(placeColor),
    "#ffff00", "#0000ff", "#808080",
  ];
  for (const [mode, vars] of Object.entries(themeVars(css)) as Array<[string, Record<string, string>]>) {
    const label = parseColor(vars["--label"]);
    for (const color of colors) {
      const fill = placeFill(color, Number(vars["--place-l"]), Number(vars["--place-c"]));
      const secondary = composite({ ...label, a: 0.84 }, fill);
      const tinted = composite({ ...label, a: 0.11 }, fill);
      const lowest = Math.min(contrastRatio(secondary, fill), contrastRatio(label, tinted));
      assert.ok(lowest >= 4.5, `${mode} ${color}: ${lowest.toFixed(2)}`);
    }
  }
});

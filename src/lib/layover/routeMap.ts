import type { AirportCoordinates } from "@/lib/constants/airportCoordinates";

export interface Point {
  x: number;
  y: number;
}

export interface MapSize {
  width: number;
  height: number;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** The same longitude, counted so that it is at most half the globe away from `from`. */
const nearLongitude = (lon: number, from: number) =>
  from + ((((lon - from + 180) % 360) + 360) % 360) - 180;

/** Points along the shortest way between two places. */
export function greatCircle(
  from: AirportCoordinates,
  to: AirportCoordinates,
  steps = 40
): AirportCoordinates[] {
  const vector = ({ lat, lon }: AirportCoordinates) => {
    const [a, b] = [toRadians(lat), toRadians(lon)];
    return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  };
  const [start, end] = [vector(from), vector(to)];
  const angle = Math.acos(
    Math.min(1, Math.max(-1, start.reduce((sum, value, axis) => sum + value * end[axis], 0)))
  );
  if (angle < 1e-6 || Math.PI - angle < 1e-6) return [from, to];
  return Array.from({ length: steps + 1 }, (_, step) => {
    const share = step / steps;
    const [x, y, z] = start.map(
      (value, axis) =>
        (Math.sin((1 - share) * angle) * value + Math.sin(share * angle) * end[axis]) /
        Math.sin(angle)
    );
    return { lat: toDegrees(Math.atan2(z, Math.hypot(x, y))), lon: toDegrees(Math.atan2(y, x)) };
  });
}

/** The frame is wide and flat, so the map may be drawn this much wider than it is. */
const MAX_STRETCH = 2.5;

/** A flat sketch that shows all given places, with the first one deciding which way round. */
export function fitMap(
  places: AirportCoordinates[],
  { width, height }: MapSize,
  padding: { x: number; y: number }
): (place: AirportCoordinates) => Point {
  const anchor = places[0].lon;
  const longitudes = places.map(({ lon }) => nearLongitude(lon, anchor));
  const latitudes = places.map(({ lat }) => lat);
  const [west, east] = [Math.min(...longitudes), Math.max(...longitudes)];
  const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)];
  const middle = { lat: (south + north) / 2, lon: (west + east) / 2 };
  // Degrees of longitude get shorter towards the poles.
  const squeeze = Math.max(0.35, Math.cos(toRadians(middle.lat)));
  const widest = (width - 2 * padding.x) / Math.max(4, (east - west) * squeeze);
  const scale = Math.min(widest, (height - 2 * padding.y) / Math.max(4, north - south));
  const scaleX = Math.min(widest, scale * MAX_STRETCH);
  return ({ lat, lon }) => ({
    x: width / 2 + (nearLongitude(lon, middle.lon) - middle.lon) * squeeze * scaleX,
    y: height / 2 - (lat - middle.lat) * scale,
  });
}

const LABEL_HEIGHT = 30;
const GAP = 6;
/** How far a label may move away from its dot, nearest first. */
const OFFSETS = [28, 62, 96, 130];

/** Centres of the labels, moved around their dots so that they do not cover each other. */
export function placeLabels(
  labels: Array<{
    at: Point;
    width: number;
    /** -1 to try the left of the dot first, 1 for the right. */
    side?: -1 | 1;
  }>,
  { width, height }: MapSize
): Point[] {
  const taken: Array<{ x: number; y: number; width: number }> = [];
  const overlap = (a: { x: number; y: number; width: number }) =>
    taken.filter(
      (b) =>
        Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP &&
        Math.abs(a.y - b.y) < LABEL_HEIGHT + 2
    ).length;
  return labels.map(({ at, width: labelWidth, side }) => {
    const inside = (x: number) =>
      Math.min(width - labelWidth / 2 - GAP, Math.max(labelWidth / 2 + GAP, x));
    const beside = labelWidth / 2 + 14;
    const candidates = [
      ...(side ? [{ x: at.x + side * beside, y: at.y }] : []),
      ...OFFSETS.flatMap((offset, index) => [
        { x: at.x, y: at.y - offset },
        { x: at.x, y: at.y + offset },
        ...[beside, -beside].map((aside) => ({ x: at.x + aside, y: at.y - index * offset })),
      ]),
    ]
      .map(({ x, y }) => ({ x: inside(x), y, width: labelWidth }))
      .filter(({ y }) => y > LABEL_HEIGHT / 2 + GAP && y < height - LABEL_HEIGHT / 2 - GAP);
    const best =
      candidates.find((candidate) => overlap(candidate) === 0) ??
      [...candidates].sort((a, b) => overlap(a) - overlap(b))[0] ?? {
        x: inside(at.x),
        y: at.y,
        width: labelWidth,
      };
    taken.push(best);
    return { x: best.x, y: best.y };
  });
}

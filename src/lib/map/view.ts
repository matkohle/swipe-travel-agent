import { geoMercator } from "d3-geo";
import type { AirportCoordinates } from "@/lib/constants/airportCoordinates";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** What lies over the edges of a map, e.g. a panel on the right. */
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Where a point of the flat map appears: `point * zoom + (x, y)`. */
export interface MapView extends Point {
  zoom: number;
}

/** Pixels per radian at zoom 1. */
const BASE_SCALE = 1000;
export const MIN_ZOOM = 0.14;
export const MAX_ZOOM = 9;
/** One place alone is shown with its country around it. */
const CLOSEST_FIT = 2.6;

/** Cut open on the far side of the globe, so that no route from there is torn apart. */
export const projectionAround = (middleLon: number) =>
  geoMercator().scale(BASE_SCALE).translate([0, 0]).rotate([-middleLon, 0]);

export type Projection = ReturnType<typeof projectionAround>;

export function project(projection: Projection, { lat, lon }: AirportCoordinates): Point {
  const [x, y] = projection([lon, lat]) ?? [0, 0];
  return { x, y };
}

export const onScreen = ({ x, y }: Point, view: MapView): Point => ({
  x: x * view.zoom + view.x,
  y: y * view.zoom + view.y,
});

const between = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** The closest view that shows all points in the part that nothing lies over. */
export function fitView(points: Point[], { width, height }: Size, inset: Inset): MapView {
  const free = {
    width: Math.max(40, width - inset.left - inset.right),
    height: Math.max(40, height - inset.top - inset.bottom),
  };
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [west, east] = points.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0];
  const [north, south] = points.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0];
  const zoom = between(
    Math.min(free.width / Math.max(1, east - west), free.height / Math.max(1, south - north)),
    MIN_ZOOM,
    CLOSEST_FIT
  );
  return {
    zoom,
    x: inset.left + free.width / 2 - ((west + east) / 2) * zoom,
    y: inset.top + free.height / 2 - ((north + south) / 2) * zoom,
  };
}

/** Zooms in or out while the point under the finger stays where it is. */
export function zoomAt(view: MapView, factor: number, at: Point): MapView {
  const zoom = between(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const change = zoom / view.zoom;
  return { zoom, x: at.x - (at.x - view.x) * change, y: at.y - (at.y - view.y) * change };
}

/** Half the way around the globe, and how far north and south there is something to see. */
const EDGE = { x: BASE_SCALE * Math.PI, north: -BASE_SCALE * 2.45, south: BASE_SCALE * 1.25 };

/** Nobody can push the map out of the frame. */
export function keepInFrame(view: MapView, { width, height }: Size): MapView {
  return {
    zoom: view.zoom,
    x: between(view.x, width / 2 - EDGE.x * view.zoom, width / 2 + EDGE.x * view.zoom),
    y: between(view.y, height / 2 - EDGE.south * view.zoom, height / 2 - EDGE.north * view.zoom),
  };
}

export interface Box extends Point, Size {}

const GAP = 4;
const isApart = (a: Box, b: Box) =>
  a.x + a.width + GAP <= b.x ||
  b.x + b.width + GAP <= a.x ||
  a.y + a.height + GAP <= b.y ||
  b.y + b.height + GAP <= a.y;

/**
 * Which of the boxes can be shown without covering each other. The first ones win, the
 * others become small dots until somebody zooms in.
 */
export function pickVisible<T extends { id: string; box: Box }>(
  boxes: T[],
  taken: Box[] = []
): Set<string> {
  const placed = [...taken];
  const visible = new Set<string>();
  for (const { id, box } of boxes) {
    if (!placed.every((other) => isApart(box, other))) continue;
    placed.push(box);
    visible.add(id);
  }
  return visible;
}

/** The places closest to home, without a few far ones that would make all others tiny. */
export function nearestShare<T extends { km: number }>(places: T[], share = 0.75): T[] {
  const sorted = [...places].sort((a, b) => a.km - b.km);
  return sorted.slice(0, Math.max(1, Math.ceil(sorted.length * share)));
}

/** Amounts on a slider: small steps where trips are cheap, large ones where they are dear. */
export const amountAt = (share: number, low: number, high: number): number =>
  Math.round((low * (high / low) ** share) / 10) * 10;

export const shareOf = (amount: number, low: number, high: number): number =>
  between(Math.log(amount / low) / Math.log(high / low), 0, 1);

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { fitMap, greatCircle, placeLabels, type Point } from "@/lib/layover/routeMap";
import type { Place } from "@/types/travel";

export interface MapStop {
  place: Place;
  /** E.g. "+€183". Missing while there is no price. */
  note?: string;
  isCheaper?: boolean;
}

const HEIGHT = 330;
const START_WIDTH = 1000;
const PADDING = { x: 130, y: 66 };
/** Rough width of one letter in a label. */
const LETTER = 7.6;

const line = (points: Point[]) =>
  points.map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** Every airport Drift knows. Together they hint at the continents. */
const ALL_AIRPORTS = Object.entries(AIRPORT_COORDINATES);

/** The way from A to B with the cities where one could stop. Wide screens only. */
export function RouteMap({
  origin,
  destination,
  stops,
  isSearching = false,
  onSelect,
}: {
  origin?: Place;
  destination?: Place;
  stops: MapStop[];
  isSearching?: boolean;
  /** Without it the cities are only shown. */
  onSelect?: (iata: string) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(START_WIDTH);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const map = useMemo(() => {
    const from = origin && AIRPORT_COORDINATES[origin.iata];
    const to = destination && AIRPORT_COORDINATES[destination.iata];
    if (!from || !to || origin.iata === destination.iata) return null;
    const size = { width, height: HEIGHT };
    const known = stops.flatMap((stop) => {
      const at = AIRPORT_COORDINATES[stop.place.iata];
      return at ? [{ stop, at }] : [];
    });
    const direct = greatCircle(from, to);
    const project = fitMap([...direct, ...known.map(({ at }) => at)], size, PADDING);
    const ends = [
      { place: origin, dot: project(from) },
      { place: destination, dot: project(to) },
    ];
    const dots = known.map(({ stop, at }) => ({
      stop,
      dot: project(at),
      path: line([...greatCircle(from, at), ...greatCircle(at, to)].map(project)),
    }));
    const labels = placeLabels(
      [
        ...ends.map(({ place, dot }, index) => ({
          at: dot,
          width: place.city.length * LETTER + 26,
          // Away from the other end, where no route is in the way.
          side: dot.x < ends[1 - index].dot.x ? (-1 as const) : (1 as const),
        })),
        ...dots.map(({ stop, dot }) => ({
          at: dot,
          width: (stop.place.city.length + (stop.note ? stop.note.length + 1 : 0)) * LETTER + 26,
        })),
      ],
      size
    );
    return {
      direct: line(direct.map(project)),
      background: ALL_AIRPORTS.map(([iata, at]) => ({ iata, ...project(at) })).filter(
        ({ x, y }) => x > 0 && x < width && y > 0 && y < HEIGHT
      ),
      ends: ends.map((end, index) => ({ ...end, label: labels[index] })),
      stops: dots.map((dot, index) => ({ ...dot, label: labels[index + ends.length] })),
    };
  }, [origin, destination, stops, width]);

  return (
    <div
      ref={frameRef}
      className="relative overflow-hidden rounded-[var(--radius-lg)] text-white"
      style={{
        height: HEIGHT,
        background: "linear-gradient(160deg, #1d4fa8 0%, #12306f 48%, #0a1a40 100%)",
      }}
    >
      {!map ? (
        <p className="flex h-full items-center justify-center px-6 text-center t-title-3 font-medium">
          Choose where you start and where you have to go. The cities on the way appear here.
        </p>
      ) : (
        <>
          <svg width={width} height={HEIGHT} aria-hidden="true" className="absolute inset-0">
            {map.background.map(({ iata, x, y }) => (
              <circle key={iata} cx={x} cy={y} r={1.6} fill="rgba(255,255,255,0.34)" />
            ))}
            {map.stops.map(({ stop, path }) => (
              <path
                key={stop.place.iata}
                d={path}
                fill="none"
                stroke={active === stop.place.iata ? "#ffffff" : "rgba(255,255,255,0.26)"}
                strokeWidth={active === stop.place.iata ? 2.4 : 1.2}
              />
            ))}
            <path
              d={map.direct}
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={2}
              strokeDasharray="2 7"
              strokeLinecap="round"
            />
            {map.stops.map(({ stop, dot, label }) => (
              <g key={stop.place.iata}>
                <line
                  x1={dot.x}
                  y1={dot.y}
                  x2={label.x}
                  y2={label.y}
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth={1}
                />
                <circle
                  cx={dot.x}
                  cy={dot.y}
                  r={5}
                  fill={stop.note ? "#ffffff" : "#12306f"}
                  stroke="#ffffff"
                  strokeWidth={2}
                  className={
                    isSearching && !stop.note ? "animate-pulse motion-reduce:animate-none" : ""
                  }
                />
              </g>
            ))}
            {map.ends.map(({ place, dot }) => (
              <circle key={place.iata} cx={dot.x} cy={dot.y} r={7} fill="#ffffff" />
            ))}
          </svg>
          {map.ends.map(({ place, label }) => (
            <span
              key={place.iata}
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-white px-3 py-1 t-footnote font-bold text-black"
              style={{ left: label.x, top: label.y }}
            >
              {place.city}
            </span>
          ))}
          {map.stops.map(({ stop, label }) => {
            const { place, note, isCheaper } = stop;
            const look = {
              className: `absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-3 py-1 t-footnote font-semibold tabular-nums ${
                note && onSelect ? "cursor-pointer" : ""
              }`,
              style: {
                left: label.x,
                top: label.y,
                background: active === place.iata ? "#ffffff" : "#17397f",
                color: active === place.iata ? "#000000" : "#ffffff",
                borderColor: "rgba(255,255,255,0.4)",
              },
              onMouseEnter: () => setActive(place.iata),
              onMouseLeave: () => setActive(null),
            };
            const text = (
              <>
                {place.city}
                {note && (
                  <span
                    className="ml-1.5"
                    style={{
                      color: active === place.iata ? "inherit" : isCheaper ? "#7ff0a2" : "#cfe0ff",
                    }}
                  >
                    {note}
                  </span>
                )}
              </>
            );
            return note && onSelect ? (
              <button
                key={place.iata}
                type="button"
                {...look}
                onFocus={() => setActive(place.iata)}
                onBlur={() => setActive(null)}
                onClick={() => onSelect(place.iata)}
              >
                {text}
              </button>
            ) : (
              <span key={place.iata} {...look}>
                {text}
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { geoPath } from "d3-geo";
import { Minus, Plus } from "lucide-react";
import type { AirportCoordinates } from "@/lib/constants/airportCoordinates";
import { useCountries } from "@/lib/map/useCountries";
import {
  fitView,
  keepInFrame,
  onScreen,
  pickVisible,
  project,
  projectionAround,
  zoomAt,
  type Box,
  type Inset,
  type MapView,
  type Point,
} from "@/lib/map/view";

export interface MapPin {
  id: string;
  at: AirportCoordinates;
  name: string;
  /** Behind the name, e.g. "€321" or "+€28". */
  note?: string;
  photo?: { url: string; focus?: number };
  /** Shown, but not what somebody is looking for, e.g. over the budget. */
  isFaded?: boolean;
}

export interface MapEnd {
  at: AirportCoordinates;
  name: string;
}

export interface MapRoute {
  way: AirportCoordinates[];
  isDotted?: boolean;
}

const START_SIZE = { width: 1000, height: 600 };
const NO_INSET: Inset = { top: 0, right: 0, bottom: 0, left: 0 };
/** Movement in pixels from which a press is a drag and no longer a tap. */
const DRAG_FROM = 5;
const ZOOM_STEP = 1.6;

/** Rough width of a label, enough to keep labels apart. */
const labelWidth = (text: string, letter: number) => text.length * letter + 20;

const PHOTO = { small: 54, large: 62, active: 88 };

function PinFace({ pin, isActive, isSmall }: { pin: MapPin; isActive: boolean; isSmall: boolean }) {
  const side = isActive ? PHOTO.active : isSmall ? PHOTO.small : PHOTO.large;
  return (
    <span className="flex flex-col items-center">
      {pin.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- delivered by Wikimedia in the right size
        <img
          src={pin.photo.url}
          alt=""
          draggable={false}
          className="object-cover"
          style={{
            width: side,
            height: side,
            borderRadius: side * 0.3,
            border: `3px solid ${isActive ? "var(--map-route)" : "#ffffff"}`,
            objectPosition: `50% ${pin.photo.focus ?? 50}%`,
            boxShadow: "0 4px 12px rgba(21, 24, 31, 0.28)",
          }}
        />
      )}
      <span
        className={`relative whitespace-nowrap font-medium tabular-nums ${
          isActive ? "rounded-[12px] px-3 py-1 text-[1rem]" : "rounded-[9px] px-2 py-0.5 text-[0.8125rem]"
        }`}
        style={{
          marginTop: pin.photo ? (isActive ? -16 : -12) : 0,
          background: isActive ? "#0071ec" : "#ffffff",
          color: isActive ? "#ffffff" : "#15181f",
          boxShadow: "0 2px 6px rgba(21, 24, 31, 0.22)",
        }}
      >
        {pin.name}
        {pin.note && <b className="ml-1 font-bold">{pin.note}</b>}
      </span>
    </span>
  );
}

/**
 * A map with photos on it. Pins that would cover each other become dots until
 * somebody zooms in; the first pins in the list have priority.
 */
export function WorldMap({
  label,
  ends,
  pins,
  routes = [],
  activeId,
  onSelect,
  focus,
  inset = NO_INSET,
  isMovable = false,
  controlsClassName = "",
  className = "relative",
  style,
}: {
  /** What the map shows, for people who cannot see it. */
  label: string;
  /** Where a trip starts and maybe where it ends. */
  ends: MapEnd[];
  pins: MapPin[];
  routes?: MapRoute[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  /** What has to be visible at first. All pins and ends without it. */
  focus?: AirportCoordinates[];
  inset?: Inset;
  /** Lets people drag and zoom. */
  isMovable?: boolean;
  controlsClassName?: string;
  /** Has to position the map ("relative" or "absolute") and give it a height. */
  className?: string;
  style?: React.CSSProperties;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(START_SIZE);
  /** Set once somebody has moved the map, for the places it showed then. */
  const [moved, setMoved] = useState<{ key: string; view: MapView } | null>(null);
  const isSmall = size.width < 640;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const middleLon = Math.round(ends[0]?.at.lon ?? 10);
  const projection = useMemo(() => projectionAround(middleLon), [middleLon]);
  const countries = useCountries(projection);

  const shown = focus ?? [...ends.map(({ at }) => at), ...pins.map(({ at }) => at)];
  const focusKey = `${middleLon}|${shown.map(({ lat, lon }) => `${lat},${lon}`).join(";")}`;
  const { top, right, bottom, left } = inset;
  const fitted = keepInFrame(
    fitView(
      shown.map((at) => project(projection, at)),
      size,
      { top, right, bottom, left }
    ),
    size
  );
  const view = moved?.key === focusKey ? moved.view : fitted;
  const move = (next: MapView) =>
    setMoved({ key: focusKey, view: keepInFrame(next, size) });

  // The browser only lets a listener stop the page from scrolling if it says so before.
  const latest = useRef({ view, move });
  useEffect(() => {
    latest.current = { view, move };
  });
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !isMovable) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { left: x, top: y } = frame.getBoundingClientRect();
      const { view: now, move: moveTo } = latest.current;
      moveTo(
        zoomAt(now, Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0022)), {
          x: event.clientX - x,
          y: event.clientY - y,
        })
      );
    };
    frame.addEventListener("wheel", handleWheel, { passive: false });
    return () => frame.removeEventListener("wheel", handleWheel);
  }, [isMovable]);

  const fingers = useRef(new Map<number, Point>());
  const drag = useRef({ distance: 0 });
  const handleDown = (event: React.PointerEvent) => {
    if (fingers.current.size === 0) drag.current.distance = 0;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const handleMove = (event: React.PointerEvent) => {
    const before = fingers.current.get(event.pointerId);
    const frame = frameRef.current;
    if (!before || !frame) return;
    const now = { x: event.clientX, y: event.clientY };
    const step = { x: now.x - before.x, y: now.y - before.y };
    drag.current.distance += Math.hypot(step.x, step.y);
    if (drag.current.distance < DRAG_FROM) return;
    // Only now, as a captured pointer would take the tap away from a pin.
    if (!frame.hasPointerCapture(event.pointerId)) frame.setPointerCapture(event.pointerId);
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, now);
    if (!other) {
      move({ ...view, x: view.x + step.x, y: view.y + step.y });
      return;
    }
    const { left: x, top: y } = frame.getBoundingClientRect();
    const spread = (a: Point) => Math.max(1, Math.hypot(a.x - other.x, a.y - other.y));
    move(
      zoomAt(
        { ...view, x: view.x + step.x / 2, y: view.y + step.y / 2 },
        spread(now) / spread(before),
        { x: (now.x + other.x) / 2 - x, y: (now.y + other.y) / 2 - y }
      )
    );
  };
  const handleUp = (event: React.PointerEvent) => fingers.current.delete(event.pointerId);
  const zoom = (factor: number) =>
    move(
      zoomAt(view, factor, {
        x: left + (size.width - left - right) / 2,
        y: top + (size.height - top - bottom) / 2,
      })
    );

  const lines = useMemo(() => {
    const draw = geoPath(projection).digits(1);
    return routes.map(({ way, isDotted }) => ({
      isDotted,
      path: draw({ type: "LineString", coordinates: way.map(({ lat, lon }) => [lon, lat]) }) ?? "",
    }));
  }, [projection, routes]);

  const spots = [...pins]
    .sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId))
    .map((pin) => {
      const at = onScreen(project(projection, pin.at), view);
      const isActive = pin.id === activeId;
      const side = pin.photo ? (isActive ? PHOTO.active : isSmall ? PHOTO.small : PHOTO.large) : 0;
      const text = `${pin.name} ${pin.note ?? ""}`;
      const width = Math.max(side, labelWidth(text, isActive ? 8.6 : 7));
      const height = side + (isActive ? 18 : 14) + (pin.photo ? 0 : 12);
      const box: Box = { x: at.x - width / 2, y: at.y - height, width, height };
      return { id: pin.id, pin, at, box, isActive };
    })
    .filter(({ box }) =>
      box.x + box.width > 0 && box.x < size.width && box.y + box.height > 0 && box.y < size.height
    );
  const endSpots = ends.map((end) => ({ ...end, spot: onScreen(project(projection, end.at), view) }));
  const visible = pickVisible(
    // Cut off at the edge, a label says nothing.
    spots.filter(
      ({ box, isActive }) =>
        !isActive && box.x >= 0 && box.x + box.width <= size.width && box.y >= 0
    ),
    [
      ...spots.flatMap(({ box, isActive }) => (isActive ? [box] : [])),
      ...endSpots.map(({ name, spot }) => ({
        x: spot.x - 10,
        y: spot.y - 11,
        width: labelWidth(name, 7.6) + 12,
        height: 22,
      })),
    ]
  );
  // The one somebody chose is always there, even right next to home.
  if (activeId) visible.add(activeId);

  return (
    <div
      ref={frameRef}
      role="group"
      aria-label={label}
      className={`select-none overflow-hidden ${isMovable ? "cursor-grab touch-none active:cursor-grabbing" : ""} ${className}`}
      style={{ background: "var(--map-sea)", ...style }}
      {...(isMovable
        ? {
            onPointerDown: handleDown,
            onPointerMove: handleMove,
            onPointerUp: handleUp,
            onPointerCancel: handleUp,
            onClickCapture: (event: React.MouseEvent) => {
              // The end of a drag is no tap on the pin below.
              if (drag.current.distance >= DRAG_FROM && event.detail > 0) event.stopPropagation();
            },
          }
        : {})}
    >
      <svg width={size.width} height={size.height} aria-hidden="true" className="absolute inset-0">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          {countries && (
            <>
              <path
                d={countries.land}
                fill="var(--map-land)"
                stroke="var(--map-coast)"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={countries.borders}
                fill="none"
                stroke="var(--map-border)"
                strokeWidth={1.1}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          {lines.map(({ path, isDotted }, index) => (
            <path
              key={index}
              d={path}
              fill="none"
              stroke="var(--map-route)"
              strokeWidth={isDotted ? 3 : 3.6}
              strokeLinecap="round"
              strokeDasharray={isDotted ? "0.5 8" : undefined}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      </svg>

      {endSpots.map(({ name, spot }) => {
        const isAtEdge = spot.x + labelWidth(name, 7.6) + 12 > size.width - right;
        return (
          <span
            key={name}
            className="pointer-events-none absolute z-[3] flex items-center gap-2 whitespace-nowrap text-[0.875rem] font-bold"
            style={{
              top: spot.y,
              color: "var(--map-text)",
              fontFamily: "var(--font-head)",
              textShadow:
                "0 0 3px var(--map-halo), 0 0 3px var(--map-halo), 0 0 6px var(--map-halo)",
              ...(isAtEdge
                ? { right: size.width - spot.x - 8, flexDirection: "row-reverse" as const }
                : { left: spot.x - 8 }),
              transform: "translateY(-50%)",
            }}
          >
            <span
              className="h-4 w-4 shrink-0 rounded-full bg-white"
              style={{ border: "4px solid #15181f", boxShadow: "0 0 0 1.5px var(--map-halo)" }}
            />
            {name}
          </span>
        );
      })}

      {spots.map(({ id, pin, at, isActive }) => {
        const isOpen = visible.has(id);
        const name = [pin.name, pin.note].filter(Boolean).join(", ");
        const look = {
          title: isOpen ? undefined : name,
          className: `absolute ${onSelect ? "cursor-pointer" : ""} ${
            isOpen ? "-translate-x-1/2 -translate-y-full" : "-translate-x-1/2 -translate-y-1/2"
          }`,
          style: {
            left: at.x,
            top: at.y,
            zIndex: isActive ? 4 : isOpen ? 2 : 1,
            opacity: pin.isFaded && !isActive ? 0.5 : 1,
          },
        };
        const face = isOpen ? (
          <PinFace pin={pin} isActive={isActive} isSmall={isSmall} />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center">
            <span
              className="h-3 w-3 rounded-full bg-white"
              style={{ border: "2.5px solid #0071ec", boxShadow: "0 1px 4px rgba(21, 24, 31, 0.3)" }}
            />
          </span>
        );
        return onSelect ? (
          <button
            key={id}
            type="button"
            aria-label={name}
            aria-pressed={isActive}
            onClick={() => onSelect(id)}
            {...look}
          >
            {face}
          </button>
        ) : (
          <span key={id} {...look}>
            {face}
          </span>
        );
      })}

      {isMovable && (
        <div
          className={`absolute z-[5] flex flex-col overflow-hidden rounded-full shadow-lg ${controlsClassName}`}
          style={{ background: "var(--bg-cell)", color: "var(--label)" }}
        >
          {[
            { name: "Zoom in", icon: Plus, factor: ZOOM_STEP },
            { name: "Zoom out", icon: Minus, factor: 1 / ZOOM_STEP },
          ].map(({ name, icon: Icon, factor }) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              onClick={() => zoom(factor)}
              className="flex h-11 w-11 items-center justify-center cursor-pointer"
            >
              <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

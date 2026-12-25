"use client";

import React, { useMemo } from "react";
import { WorldMap, type MapPin } from "@/components/map/WorldMap";
import { destinationByIata, destinationByName } from "@/data/destinations";
import { useIsWide } from "@/lib/browser/useIsWide";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { photoAtWidth } from "@/lib/constants/images";
import type { Place } from "@/types/travel";

export interface MapStop {
  place: Place;
  /** E.g. "+€183". Missing while there is no price. */
  note?: string;
}

const INSET = {
  wide: { top: 120, right: 110, bottom: 50, left: 80 },
  phone: { top: 105, right: 84, bottom: 62, left: 60 },
};

/** Photo of a stop, if Drift has one with a known licence. */
export const photoOf = (stop: Place) =>
  (destinationByIata(stop.iata) ?? destinationByName(stop.city))?.photo;

/** The way from A to B, with the cities where one could stop. */
export function LayoverMap({
  origin,
  destination,
  stops,
  activeIata,
  onSelect,
}: {
  origin?: Place;
  destination?: Place;
  stops: MapStop[];
  /** The stop the route goes through. */
  activeIata?: string;
  /** Without it the cities are only shown. */
  onSelect?: (iata: string) => void;
}) {
  const isWide = useIsWide();
  const from = origin && AIRPORT_COORDINATES[origin.iata];
  const to = destination && AIRPORT_COORDINATES[destination.iata];
  const via = activeIata ? AIRPORT_COORDINATES[activeIata] : undefined;
  const routes = useMemo(
    () =>
      from && to
        ? [{ way: [from, to], isDotted: true }, ...(via ? [{ way: [from, via, to] }] : [])]
        : [],
    [from, to, via]
  );
  const pins = stops.flatMap(({ place, note }): MapPin[] => {
    const at = AIRPORT_COORDINATES[place.iata];
    const photo = photoOf(place);
    if (!at) return [];
    return [
      {
        id: place.iata,
        at,
        name: place.city,
        note,
        ...(photo ? { photo: { url: photoAtWidth(photo.url, 500), focus: photo.focus } } : {}),
      },
    ];
  });
  return (
    <WorldMap
      label={
        origin && destination
          ? `Map from ${origin.city} to ${destination.city} with ${pins.length} possible stops`
          : "Map"
      }
      ends={[
        ...(origin && from ? [{ at: from, name: origin.city }] : []),
        ...(destination && to && destination.iata !== origin?.iata
          ? [{ at: to, name: destination.city }]
          : []),
      ]}
      pins={pins}
      routes={routes}
      activeId={activeIata}
      onSelect={onSelect}
      inset={isWide ? INSET.wide : INSET.phone}
      // On a phone a finger on the map has to scroll the page.
      isMovable={isWide}
      className="relative h-full w-full"
      controlsClassName="bottom-5 right-5"
    />
  );
}

/** The map beside the text, or above it on a phone. */
export function BesideMap({ map, children }: { map: React.ReactNode; children: React.ReactNode }) {
  const isWide = useIsWide();
  if (isWide) {
    return (
      <div className="grid grid-cols-[minmax(400px,480px)_minmax(0,1fr)] items-start gap-9">
        <div className="min-w-0 space-y-5">{children}</div>
        <div className="sticky top-[96px] h-[calc(100dvh-124px)] min-h-[420px] overflow-hidden rounded-[28px]">
          {map}
        </div>
      </div>
    );
  }
  if (!map) return <div className="mx-auto max-w-[640px] space-y-5">{children}</div>;
  return (
    <div>
      <div className="-mx-4 mt-[calc(-14px-env(safe-area-inset-top))] h-[38dvh] min-h-[270px] max-h-[360px] overflow-hidden sm:-mx-6 min-[900px]:mx-0 min-[900px]:mt-0 min-[900px]:rounded-[28px]">
        {map}
      </div>
      <div
        className="relative -mx-4 -mt-7 rounded-t-[30px] px-4 pt-6 sm:-mx-6 sm:px-6 min-[900px]:mx-0 min-[900px]:mt-0 min-[900px]:px-0"
        style={{ background: "var(--bg)" }}
      >
        <div className="mx-auto max-w-[640px] space-y-5">{children}</div>
      </div>
    </div>
  );
}

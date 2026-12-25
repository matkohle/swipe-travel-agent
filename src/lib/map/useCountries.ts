"use client";

import { useEffect, useMemo, useState } from "react";
import { geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Projection } from "@/lib/map/view";

type World = Topology<{ countries: GeometryCollection }>;

/** Country outlines from Natural Earth (public domain), by way of world-atlas. */
const WORLD_URL = "/map/countries.json";

let world: Promise<World | null> | undefined;

/** Loaded once, with the first map. Without it a map still shows its places. */
function loadWorld(): Promise<World | null> {
  world ??= fetch(WORLD_URL)
    .then((response) => (response.ok ? (response.json() as Promise<World>) : null))
    .catch(() => null)
    .then((loaded) => {
      if (!loaded) world = undefined;
      return loaded;
    });
  return world;
}

export interface CountryPaths {
  land: string;
  borders: string;
}

export function useCountries(projection: Projection): CountryPaths | null {
  const [loaded, setLoaded] = useState<World | null>(null);
  useEffect(() => {
    let isOver = false;
    void loadWorld().then((result) => {
      if (!isOver) setLoaded(result);
    });
    return () => {
      isOver = true;
    };
  }, []);

  return useMemo(() => {
    if (!loaded) return null;
    const { countries } = loaded.objects;
    const draw = geoPath(projection).digits(1);
    return {
      land: draw(feature(loaded, countries)) ?? "",
      borders: draw(mesh(loaded, countries, (a, b) => a !== b)) ?? "",
    };
  }, [loaded, projection]);
}

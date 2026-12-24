"use client";

import { useSyncExternalStore } from "react";

/** Room for the chat next to a trip. */
const WIDE = "(min-width: 1080px)";

export function useIsWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false
  );
}

"use client";

import { useSyncExternalStore } from "react";

const KEY = "drift:reveal";
const listeners = new Set<() => void>();

const read = (): boolean => {
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

function choose(isOn: boolean): void {
  try {
    if (isOn) window.localStorage.setItem(KEY, "on");
    else window.localStorage.removeItem(KEY);
  } catch {
    // Without storage the switch stays off
  }
  listeners.forEach((listener) => listener());
}

/** Whether suggestions start with a reveal. The same for search and layover. */
export function useRevealChoice(): [boolean, (isOn: boolean) => void] {
  const isOn = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => false
  );
  return [isOn, choose];
}

import { useEffect } from "react";

/**
 * Keeps the screen on while something is loading that takes longer than a phone waits
 * before it locks itself. Where that is not possible, nothing happens.
 */
export function useScreenAwake(isNeeded: boolean): void {
  useEffect(() => {
    if (!isNeeded || !("wakeLock" in navigator)) return;
    let isOver = false;
    let lock: WakeLockSentinel | undefined;
    const keepOn = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const given = await navigator.wakeLock.request("screen");
        if (isOver) await given.release();
        else lock = given;
      } catch {
        // Refused, e.g. because the battery is low
      }
    };
    void keepOn();
    // The browser takes it back whenever the page is hidden.
    document.addEventListener("visibilitychange", keepOn);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", keepOn);
      void lock?.release().catch(() => {});
    };
  }, [isNeeded]);
}

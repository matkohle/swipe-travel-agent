const TICK_MS = 500;
/** Two looks at the clock are never further apart than this while a page is running. */
const LONGEST_GAP_MS = 2_000;

/**
 * Counts only the time in which this page is running. A phone stops a page as soon as its
 * screen goes dark or another app is opened, while the time of day goes on. A search that
 * trusts the time of day is then over before it could ask again.
 */
export function startRunningClock() {
  let elapsedMs = 0;
  let lastLook = Date.now();
  const waiting: Array<{ ms: number; resolve: () => void }> = [];
  const look = () => {
    const now = Date.now();
    elapsedMs += Math.min(LONGEST_GAP_MS, Math.max(0, now - lastLook));
    lastLook = now;
    for (const entry of waiting) if (elapsedMs >= entry.ms) entry.resolve();
  };
  const timer = setInterval(look, TICK_MS);
  return {
    elapsedMs(): number {
      look();
      return elapsedMs;
    },
    /** Resolves once the page has been running for this long. Never does after `stop`. */
    reaches: (ms: number) => new Promise<void>((resolve) => waiting.push({ ms, resolve })),
    stop: () => clearInterval(timer),
  };
}

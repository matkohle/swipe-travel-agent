const TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 400;

/**
 * Remembers answers for half an hour and lets identical searches share one request,
 * so that Drift asks public servers as rarely as possible. Failures are not kept.
 */
export function createSharedCache<T>() {
  const done = new Map<string, { expiresAt: number; value: T }>();
  const pending = new Map<string, Promise<T>>();
  return {
    clear() {
      done.clear();
      pending.clear();
    },
    get(key: string, load: () => Promise<T>): Promise<T> {
      const hit = done.get(key);
      if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
      const running = pending.get(key);
      if (running) return running;
      const run = load()
        .then((value) => {
          const oldest = done.keys().next().value;
          if (done.size >= MAX_ENTRIES && oldest !== undefined) done.delete(oldest);
          done.set(key, { expiresAt: Date.now() + TTL_MS, value });
          return value;
        })
        .finally(() => pending.delete(key));
      pending.set(key, run);
      return run;
    },
  };
}

/** Runs at most `limit` tasks at a time; the others wait their turn, urgent ones in front. */
export function createQueue(limit: number) {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async <T>(task: () => Promise<T>, isUrgent = false): Promise<T> => {
    if (running >= limit) {
      await new Promise<void>((resolve) =>
        isUrgent ? waiting.unshift(resolve) : waiting.push(resolve)
      );
    }
    running += 1;
    try {
      return await task();
    } finally {
      running -= 1;
      waiting.shift()?.();
    }
  };
}

export const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

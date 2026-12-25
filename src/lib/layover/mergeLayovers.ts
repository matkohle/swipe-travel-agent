import type { LayoverResponse } from "@/lib/layover/types";

/** After a finished search, an older price that was not found again may stay this long. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * Adds what an earlier search for the same request found and this one has not (yet).
 * Kiwi.com does not always answer, so a missing city does not mean that it is gone.
 * Earlier cities keep the time of their price and are compared with the new direct flight.
 */
export function mergeLayovers(
  earlier: LayoverResponse | null,
  found: LayoverResponse,
  isDone: boolean,
  now = Date.now()
): LayoverResponse {
  if (!earlier) return found;
  const kept = earlier.options.flatMap((option) => {
    const checkedAt = option.checkedAt ?? earlier.checkedAt;
    const isFound = found.options.some(({ stop }) => stop.city === option.stop.city);
    if (isFound || (isDone && now - Date.parse(checkedAt) > KEEP_MS)) return [];
    const choices = option.choices.map((choice) => ({
      ...choice,
      extraCost: choice.price - found.baseline.price,
    }));
    return [{ ...option, choices, checkedAt }];
  });
  return {
    ...found,
    options: [...found.options, ...kept].sort((a, b) => a.choices[0].price - b.choices[0].price),
    unpriced: found.unpriced.filter(({ city }) => !kept.some(({ stop }) => stop.city === city)),
  };
}

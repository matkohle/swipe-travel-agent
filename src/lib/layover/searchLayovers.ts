import { findLayovers } from "@/lib/layover/findLayovers";
import { describeLayoverError, NO_FLIGHT_MESSAGE } from "@/lib/layover/messages";
import {
  LayoverUpdateSchema,
  type LayoverRequest,
  type LayoverResponse,
} from "@/lib/layover/types";
import { KIWI_URL, searchKiwi } from "@/lib/search/open/kiwi";
import { pause } from "@/lib/search/open/cache";
import { canReach, OpenServerError } from "@/lib/search/open/mcp";

/** Its message can be shown as it is. */
export class LayoverSearchError extends Error {}

type OnUpdate = (result: LayoverResponse, isDone: boolean) => void;

/** Splits a streamed answer into its lines. */
async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) yield line;
    if (done) break;
  }
  if (rest.trim()) yield rest;
}

const CONNECTION_TRIES = 3;
const CONNECTION_PAUSE_MS = 500;

/** Reads one streamed answer. False if the connection ended before the search did. */
async function readFromDrift(
  request: LayoverRequest,
  signal: AbortSignal,
  onUpdate: OnUpdate
): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch("/api/layovers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch {
    return false;
  }
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new LayoverSearchError(
      typeof body?.error === "string" ? body.error : "That did not work. Please try again."
    );
  }
  try {
    for await (const line of readLines(response.body)) {
      const update = LayoverUpdateSchema.safeParse(JSON.parse(line));
      if (!update.success) continue;
      if ("error" in update.data) throw new LayoverSearchError(update.data.error);
      onUpdate(update.data.result, update.data.isDone);
      if (update.data.isDone) return true;
    }
  } catch (error) {
    if (error instanceof LayoverSearchError) throw error;
  }
  return false;
}

async function searchThroughDrift(
  request: LayoverRequest,
  signal: AbortSignal,
  onUpdate: OnUpdate
): Promise<void> {
  let best: LayoverResponse | undefined;
  // A phone that locks itself cuts the connection. The server remembers the answers it got,
  // so asking again goes on from there.
  for (let attempt = 1; attempt <= CONNECTION_TRIES && !signal.aborted; attempt += 1) {
    if (attempt > 1) await pause(CONNECTION_PAUSE_MS);
    const isDone = await readFromDrift(request, signal, (result, isLast) => {
      // A new connection starts from the beginning and must not take cities away.
      if (!best || result.options.length >= best.options.length) best = result;
      onUpdate(best, isLast);
    });
    if (isDone) return;
  }
  if (!best) throw new LayoverSearchError("Could not reach Drift. Check your connection.");
  // What was found so far is still right.
  onUpdate(best, true);
}

/**
 * Looks for layovers from this browser, as Kiwi.com gives each visitor their own share of
 * answers. Drift's server has one address for everybody and gets far fewer. It only steps
 * in if this browser cannot reach Kiwi.com, e.g. because something blocks it.
 */
export async function searchLayovers(
  request: LayoverRequest,
  signal: AbortSignal,
  onUpdate: OnUpdate
): Promise<void> {
  const report: OnUpdate = (result, isDone) => {
    if (!signal.aborted) onUpdate(result, isDone);
  };
  if (!(await canReach(KIWI_URL))) return searchThroughDrift(request, signal, report);
  let result: LayoverResponse | null;
  try {
    result = await findLayovers(
      request,
      (search) =>
        searchKiwi({ ...search, signal }).catch((error: unknown) => {
          // An earlier search for the same flight was stopped, but this one is wanted.
          const isLeftOver =
            error instanceof OpenServerError && error.reason === "stopped" && !signal.aborted;
          if (!isLeftOver) throw error;
          return searchKiwi({ ...search, signal });
        }),
      (soFar) => report(soFar, false)
    );
  } catch (error) {
    throw new LayoverSearchError(describeLayoverError(error));
  }
  if (!result) throw new LayoverSearchError(NO_FLIGHT_MESSAGE);
  report(result, true);
}

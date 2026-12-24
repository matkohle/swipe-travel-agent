/*
 * A minimal client for public MCP servers that travel companies run for software
 * like Drift. No key and no account. Only the figures are read: texts in an answer
 * that tell an assistant how to behave are never used.
 */
import { pause } from "@/lib/search/open/cache";

const PROTOCOL_VERSION = "2025-06-18";
const IS_BROWSER = typeof window !== "undefined";

export class OpenServerError extends Error {
  /**
   * "limited": the server wants fewer requests. "paused": nobody asked, because the server
   * is given a rest after a limit or several failures. "stopped": nobody wants the answer
   * any more.
   */
  readonly reason:
    | "unreachable"
    | "timeout"
    | "refused"
    | "unreadable"
    | "limited"
    | "paused"
    | "stopped";

  constructor(reason: OpenServerError["reason"], host: string) {
    super(`${host}: ${reason}`);
    this.name = "OpenServerError";
    this.reason = reason;
  }
}

interface RpcReply {
  id?: number;
  result?: {
    isError?: boolean;
    structuredContent?: unknown;
    content?: Array<{ type?: string; text?: string }>;
  };
  error?: unknown;
}

/** After a server could not be reached several times in a row, nobody waits for it for a while. */
const FAILURES_BEFORE_PAUSE = 6;
const PAUSE_AFTER_FAILURE_MS = 10_000;
const MAX_REST_MS = 60_000;
const failures = new Map<string, number>();
const downUntil = new Map<string, number>();

/** Per server that was greeted, its session. Empty if it gave none, as Kiwi.com does. */
const sessionIds = new Map<string, string>();
const greetings = new Map<string, Promise<void>>();
let nextId = 0;

export function forgetOpenSessions(): void {
  sessionIds.clear();
  greetings.clear();
  downUntil.clear();
  failures.clear();
}

/** An answer is plain JSON or a short event stream. */
function readReply(text: string, id: number): RpcReply | null {
  const parse = (raw: string): RpcReply | null => {
    try {
      return JSON.parse(raw) as RpcReply;
    } catch {
      return null;
    }
  };
  const events = text
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => parse(line.slice(5)));
  return events.length > 0
    ? (events.find((event) => event?.id === id) ?? null)
    : parse(text);
}

async function post(
  url: string,
  message: Record<string, unknown>,
  signal: AbortSignal
): Promise<Response> {
  const sessionId = sessionIds.get(url);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      // Browsers may send only what the server lists, and Kiwi.com does not list these.
      ...(IS_BROWSER ? {} : { "MCP-Protocol-Version": PROTOCOL_VERSION }),
      ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
    },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    body: JSON.stringify({ jsonrpc: "2.0", ...message }),
    cache: "no-store",
    signal,
  });
  const given = response.headers.get("mcp-session-id");
  if (given) sessionIds.set(url, given);
  return response;
}

async function open(url: string, signal: AbortSignal): Promise<void> {
  const response = await post(
    url,
    {
      id: ++nextId,
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "drift", version: "3" },
      },
    },
    signal
  );
  await response.text();
  if (!response.ok) throw refusal(response, new URL(url).host);
  if (!sessionIds.has(url)) sessionIds.set(url, "");
  await (await post(url, { method: "notifications/initialized" }, signal)).text();
}

/** Greets a server once, however many searches start at the same time. */
function greet(url: string, signal: AbortSignal): Promise<void> {
  const running = greetings.get(url);
  if (running) return running;
  const greeting = open(url, signal).finally(() => greetings.delete(url));
  greetings.set(url, greeting);
  return greeting;
}

/** An error for an HTTP status. A limit is respected by everybody at once. */
function refusal(response: Response, host: string): OpenServerError {
  if (response.status !== 429) return new OpenServerError("refused", host);
  const seconds = Number(response.headers.get("retry-after"));
  const restMs = seconds > 0 ? Math.min(MAX_REST_MS, seconds * 1000) : PAUSE_AFTER_FAILURE_MS;
  downUntil.set(host, Date.now() + restMs);
  return new OpenServerError("limited", host);
}

const GREETING_TIMEOUT_MS = 10_000;
/** A phone loses its connection for a moment now and then. */
const GREETING_TRIES = 3;
const GREETING_PAUSE_MS = 300;

/** False if nothing gets through to a server from here. A slow or unwilling one counts as reached. */
export async function canReach(url: string): Promise<boolean> {
  if (sessionIds.has(url)) return true;
  for (let attempt = 1; attempt <= GREETING_TRIES; attempt += 1) {
    try {
      await greet(url, AbortSignal.timeout(GREETING_TIMEOUT_MS));
      return true;
    } catch (error) {
      if (!(error instanceof TypeError)) return true;
      if (attempt < GREETING_TRIES) await pause(attempt * GREETING_PAUSE_MS);
    }
  }
  return false;
}

/** Whether a server is given a rest, so that a call would fail without asking it. */
export const isResting = (url: string): boolean =>
  (downUntil.get(new URL(url).host) ?? 0) > Date.now();

/** Calls one tool and returns its data. Throws OpenServerError. */
export async function callOpenTool(
  url: string,
  name: string,
  args: Record<string, unknown>,
  timeoutMs: number
): Promise<unknown> {
  const { host } = new URL(url);
  if (isResting(url)) throw new OpenServerError("paused", host);
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    if (!sessionIds.has(url)) await greet(url, signal);
    const id = ++nextId;
    const response = await post(
      url,
      { id, method: "tools/call", params: { name, arguments: args } },
      signal
    );
    const text = await response.text();
    failures.delete(host);
    if (!response.ok) {
      // An expired session looks like this. The caller's next try opens a new one.
      if (sessionIds.get(url)) sessionIds.delete(url);
      throw refusal(response, host);
    }
    const result = readReply(text, id)?.result;
    if (!result || result.isError) throw new OpenServerError("refused", host);
    if (result.structuredContent) return result.structuredContent;
    return JSON.parse(result.content?.map((part) => part.text ?? "").join("") ?? "");
  } catch (error) {
    if (error instanceof OpenServerError) throw error;
    if (error instanceof SyntaxError) throw new OpenServerError("unreadable", host);
    const isTimeout =
      error instanceof Error && /Timeout|Abort/.test(error.name);
    const inARow = (failures.get(host) ?? 0) + 1;
    failures.set(host, inARow);
    if (inARow >= FAILURES_BEFORE_PAUSE) {
      failures.delete(host);
      downUntil.set(host, Date.now() + PAUSE_AFTER_FAILURE_MS);
    }
    throw new OpenServerError(isTimeout ? "timeout" : "unreachable", host);
  }
}

/*
 * A minimal client for public MCP servers that travel companies run for software
 * like Drift. No key and no account. Only the figures are read: texts in an answer
 * that tell an assistant how to behave are never used.
 */
const PROTOCOL_VERSION = "2025-06-18";

export class OpenServerError extends Error {
  /** "paused" means nobody asked, because the server has just failed several times. */
  readonly reason: "unreachable" | "timeout" | "refused" | "unreadable" | "paused";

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
const failures = new Map<string, number>();
const downUntil = new Map<string, number>();

const sessionIds = new Map<string, string>();
let nextId = 0;

export function forgetOpenSessions(): void {
  sessionIds.clear();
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
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
    },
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
  if (!response.ok) throw new OpenServerError("refused", new URL(url).host);
  await (await post(url, { method: "notifications/initialized" }, signal)).text();
}

/** Calls one tool and returns its data. Throws OpenServerError. */
export async function callOpenTool(
  url: string,
  name: string,
  args: Record<string, unknown>,
  timeoutMs: number
): Promise<unknown> {
  const { host } = new URL(url);
  if ((downUntil.get(host) ?? 0) > Date.now()) throw new OpenServerError("paused", host);
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    if (!sessionIds.has(url)) await open(url, signal);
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
      sessionIds.delete(url);
      throw new OpenServerError("refused", host);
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

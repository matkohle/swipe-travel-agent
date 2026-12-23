import { createHash } from "node:crypto";
import {
  TravelProviderError,
  classifyHttpFailure,
  describeProviderError,
  readProviderErrorText,
  type TravelDataKind,
} from "@/lib/search/providers/errors";
import type { LiveTravelEngine } from "@/types/travel";

/** Hard limit on paid provider calls for one user search, retries included. */
export const MAX_CALLS_PER_SEARCH = 14;

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const DEFAULT_DEADLINE_MS = 45_000;
const RETRY_DELAY_MS = 400;

const responseCache = new Map<string, { expiresAt: number; payload: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();

export function clearProviderCache(): void {
  responseCache.clear();
  inFlight.clear();
}

/**
 * Tracks what one user search spends and what went wrong along the way.
 * Cached and shared responses cost nothing.
 */
export class SearchSession {
  readonly maxCalls: number;
  private used = 0;
  private readonly deadlineAt: number;
  private readonly blocked = new Map<LiveTravelEngine, TravelProviderError>();
  private readonly issueMap = new Map<
    string,
    { error: TravelProviderError; dataKind: TravelDataKind }
  >();

  constructor(options: { maxCalls?: number; deadlineMs?: number } = {}) {
    this.maxCalls = options.maxCalls ?? MAX_CALLS_PER_SEARCH;
    this.deadlineAt = Date.now() + (options.deadlineMs ?? DEFAULT_DEADLINE_MS);
  }

  get callsUsed(): number {
    return this.used;
  }

  get callsLeft(): number {
    return Math.max(0, this.maxCalls - this.used);
  }

  /** User-facing messages, each shown once. */
  get issues(): string[] {
    return Array.from(
      new Set(
        Array.from(this.issueMap.values()).map(({ error, dataKind }) =>
          describeProviderError(error, dataKind)
        )
      )
    );
  }

  report(error: TravelProviderError, dataKind: TravelDataKind): void {
    this.issueMap.set(`${error.provider}:${error.kind}:${dataKind}`, {
      error,
      dataKind,
    });
  }

  /** Reserves one paid call, or throws if this search may not make it. */
  spend(provider: LiveTravelEngine): void {
    const block = this.blocked.get(provider);
    if (block) throw block;
    if (this.used >= this.maxCalls) {
      throw new TravelProviderError({ kind: "call-limit", provider });
    }
    this.used += 1;
  }

  block(error: TravelProviderError): void {
    this.blocked.set(error.provider, error);
  }

  timeLeftMs(): number {
    return this.deadlineAt - Date.now();
  }
}

export interface ProviderRequest {
  provider: LiveTravelEngine;
  /** Full URL without the credential. Also used to recognise identical searches. */
  url: string;
  apiKey: string;
  timeoutMs: number;
  method?: "GET" | "POST";
  body?: unknown;
}

function cacheKeyFor(request: ProviderRequest): string {
  // Scoped per account, so one person's paid results are never served to another.
  const account = createHash("sha256")
    .update(request.apiKey)
    .digest("hex")
    .slice(0, 16);
  return `${request.provider}|${account}|${request.url}|${
    request.body ? JSON.stringify(request.body) : ""
  }`;
}

function withCredential(request: ProviderRequest): string {
  const url = new URL(request.url);
  url.searchParams.set(
    request.provider === "apify" ? "token" : "api_key",
    request.apiKey
  );
  return url.toString();
}

async function callOnce(
  session: SearchSession,
  request: ProviderRequest
): Promise<unknown> {
  const { provider } = request;
  const timeLeft = session.timeLeftMs();
  if (timeLeft <= 0) {
    throw new TravelProviderError({ kind: "timeout", provider });
  }
  session.spend(provider);

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(withCredential(request), {
      method: request.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(request.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(request.body ? { body: JSON.stringify(request.body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(Math.min(request.timeoutMs, timeLeft)),
    });
    const text = await response.text();
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = undefined;
    }
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new TravelProviderError({
      kind: isTimeout ? "timeout" : "network",
      provider,
    });
  }

  if (!response.ok) throw classifyHttpFailure(provider, response.status, body);
  if (body === undefined || body === null || typeof body !== "object") {
    throw new TravelProviderError({ kind: "unexpected-response", provider });
  }

  const errorText = readProviderErrorText(body);
  // "No results" arrives as a successful, billed response with an error text: keep and cache it.
  if (errorText && !/hasn't returned any results|no results/i.test(errorText)) {
    throw new TravelProviderError({
      kind: "unexpected-response",
      provider,
      status: response.status,
      detail: errorText,
    });
  }
  return body;
}

/**
 * Makes one provider request with caching, sharing of identical in-flight requests,
 * and a single retry for temporary failures. Throws TravelProviderError on failure.
 */
export async function requestProvider(
  session: SearchSession,
  request: ProviderRequest
): Promise<unknown> {
  const key = cacheKeyFor(request);
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;
  if (cached) responseCache.delete(key);

  const pending = inFlight.get(key);
  if (pending) return pending;

  const run = (async () => {
    try {
      let payload: unknown;
      try {
        payload = await callOnce(session, request);
      } catch (error) {
        if (!(error instanceof TravelProviderError) || !error.isRetryable) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        if (session.callsLeft === 0) throw error;
        payload = await callOnce(session, request);
      }

      if (responseCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = responseCache.keys().next().value;
        if (oldest !== undefined) responseCache.delete(oldest);
      }
      responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
      return payload;
    } catch (error) {
      if (error instanceof TravelProviderError && error.blocksProvider) {
        session.block(error);
      }
      throw error;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, run);
  return run;
}

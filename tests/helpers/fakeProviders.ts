import { readFileSync } from "node:fs";

export interface FixtureResponse {
  live: boolean;
  status: number;
  body: unknown;
}

export function fixture(name: string): FixtureResponse {
  return JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8")
  ) as FixtureResponse;
}

export type Reply = FixtureResponse | { status: number; body: unknown } | Error;

/** Replaces global fetch so no test can reach a real, paid provider. */
export function fakeFetch(answer: (url: URL, init?: RequestInit) => Reply) {
  const calls: Array<{ url: URL; init?: RequestInit }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({ url, init });
    const reply = answer(url, init);
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return calls;
}

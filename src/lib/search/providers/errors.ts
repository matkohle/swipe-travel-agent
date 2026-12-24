import type { LiveTravelEngine } from "@/types/travel";

export type ProviderErrorKind =
  | "invalid-key"
  | "quota"
  | "rate-limit"
  | "bad-request"
  | "timeout"
  | "network"
  | "provider-down"
  | "no-results"
  | "unexpected-response"
  | "call-limit";

export type TravelDataKind = "flights" | "stays";

const PROVIDER_LABELS: Record<LiveTravelEngine, string> = {
  kiwi: "Kiwi.com",
  trivago: "trivago",
  serpapi: "SerpApi",
  searchapi: "SearchApi",
  apify: "Apify",
};

/** A failed provider call. `detail` is the provider's own text and never contains a key. */
export class TravelProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly provider: LiveTravelEngine;
  readonly status?: number;
  readonly detail?: string;

  constructor(params: {
    kind: ProviderErrorKind;
    provider: LiveTravelEngine;
    status?: number;
    detail?: string;
  }) {
    super(`${params.provider}: ${params.kind}`);
    this.name = "TravelProviderError";
    this.kind = params.kind;
    this.provider = params.provider;
    this.status = params.status;
    this.detail = params.detail;
  }

  /** Worth one more try. Timeouts are excluded: they already used up most of the time available. */
  get isRetryable(): boolean {
    return this.kind === "network" || this.kind === "provider-down";
  }

  /** The same account will keep failing, so later calls in this search are pointless. */
  get blocksProvider(): boolean {
    return (
      this.kind === "invalid-key" ||
      this.kind === "quota" ||
      this.kind === "rate-limit"
    );
  }
}

/** Reads the error text from the shapes SerpApi, SearchApi and Apify use. */
export function readProviderErrorText(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const { error, message } = body as { error?: unknown; message?: unknown };
  const nested =
    error && typeof error === "object"
      ? (error as { message?: unknown }).message
      : undefined;
  for (const candidate of [error, nested, message]) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return undefined;
}

export function classifyHttpFailure(
  provider: LiveTravelEngine,
  status: number,
  body: unknown
): TravelProviderError {
  const detail = readProviderErrorText(body);
  const text = detail?.toLowerCase() ?? "";
  let kind: ProviderErrorKind;

  if (status === 401 || status === 403) {
    kind = "invalid-key";
  } else if (status === 402) {
    kind = "quota";
  } else if (status === 429) {
    // SerpApi uses 429 both for its hourly limit and for an empty account.
    kind = /run out|no searches|credits|quota|monthly/.test(text)
      ? "quota"
      : "rate-limit";
  } else if (status === 408) {
    kind = "timeout";
  } else if (status >= 500) {
    kind = "provider-down";
  } else {
    kind = "bad-request";
  }

  return new TravelProviderError({ kind, provider, status, detail });
}

/** Plain-language explanation for the user. */
export function describeProviderError(
  error: TravelProviderError,
  dataKind: TravelDataKind
): string {
  const name = PROVIDER_LABELS[error.provider];
  switch (error.kind) {
    case "invalid-key":
      return `${name} did not accept the API key. Check it in Profile → Keys.`;
    case "quota":
      return `Your ${name} account has no searches left.`;
    case "rate-limit":
      return `${name} is limiting requests right now. Try again later.`;
    case "timeout":
      return `${name} took too long to return ${dataKind}.`;
    case "network":
      return `Could not reach ${name} for ${dataKind}.`;
    case "provider-down":
      return `${name} is having problems, so ${dataKind} could not be loaded.`;
    case "no-results":
      return `${name} found no suitable ${dataKind} for some of these dates.`;
    case "call-limit":
      return `This search reached its limit of paid lookups, so some ${dataKind} were not priced.`;
    case "bad-request":
    case "unexpected-response":
      return `${name} returned a response Drift could not use for ${dataKind}.`;
  }
}

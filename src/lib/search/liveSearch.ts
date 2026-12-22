import { sanitizeExternalUrl } from "@/lib/booking/links";

export interface LiveSearchSnippet {
  title: string;
  url: string;
  snippet: string;
}

export interface LiveSearchResult {
  snippets: LiveSearchSnippet[];
  sourceEngine: "live-deepseek-search" | "live-tavily-search" | "none";
  checkedAt: string;
}

const SEARCH_TIMEOUT_MS = 10_000;
const MAX_QUERIES = 5;
const MAX_SNIPPET_LENGTH = 360;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstNonEmptyString(
  record: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}

function findCandidateResultArrays(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const obj = asRecord(payload);
  if (!obj) return [];

  const directKeys = [
    "results",
    "items",
    "web_pages",
    "webPages",
    "search_results",
    "data",
  ];

  for (const key of directKeys) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) {
      return candidate;
    }
    const nested = asRecord(candidate);
    if (nested) {
      for (const nestedKey of [
        "results",
        "items",
        "web_pages",
        "value",
        "search_results",
      ]) {
        if (Array.isArray(nested[nestedKey])) {
          return nested[nestedKey] as unknown[];
        }
      }
    }
  }

  return [];
}

function extractSnippetsFromPayload(payload: unknown): LiveSearchSnippet[] {
  const rawItems = findCandidateResultArrays(payload);
  const parsed: LiveSearchSnippet[] = [];

  for (const item of rawItems) {
    const record = asRecord(item);
    if (!record) continue;

    const rawUrl = firstNonEmptyString(record, ["url", "link", "uri", "href"]);
    const url = sanitizeExternalUrl(rawUrl);
    if (!url) continue;

    const rawTitle = firstNonEmptyString(record, [
      "title",
      "name",
      "headline",
      "site_name",
    ]);
    const title = rawTitle ?? new URL(url).hostname;

    const rawSnippet =
      firstNonEmptyString(record, [
        "snippet",
        "description",
        "summary",
        "content",
        "text",
      ]) ?? title;

    const snippet =
      rawSnippet.length > MAX_SNIPPET_LENGTH
        ? `${rawSnippet.slice(0, MAX_SNIPPET_LENGTH - 1)}…`
        : rawSnippet;

    parsed.push({ title, url, snippet });
  }

  return parsed;
}

function deduplicateSnippets(
  snippets: LiveSearchSnippet[]
): LiveSearchSnippet[] {
  const seen = new Set<string>();
  const unique: LiveSearchSnippet[] = [];

  for (const item of snippets) {
    const key = item.url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  return unique;
}

async function queryDeepSeekSearch(
  query: string,
  apiKey: string
): Promise<LiveSearchSnippet[]> {
  try {
    const response = await fetch("https://api.deepseek.com/v1/tools/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        count: 5,
        need_content: false,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return [];
    }

    const payload: unknown = await response.json();
    return extractSnippetsFromPayload(payload);
  } catch {
    return [];
  }
}

async function queryTavilySearch(
  query: string,
  apiKey: string
): Promise<LiveSearchSnippet[]> {
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: 5,
        search_depth: "basic",
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return [];
    }

    const payload: unknown = await response.json();
    return extractSnippetsFromPayload(payload);
  } catch {
    return [];
  }
}

async function runBatchSearch(
  queries: string[],
  searchFn: (query: string) => Promise<LiveSearchSnippet[]>
): Promise<LiveSearchSnippet[]> {
  const settled = await Promise.allSettled(queries.map(searchFn));
  const collected: LiveSearchSnippet[] = [];

  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      collected.push(...outcome.value);
    }
  }

  return deduplicateSnippets(collected);
}

/**
 * Runs live web searches via DeepSeek Search first, falling back to Tavily Search
 * when DeepSeek Search yields zero results or fails.
 */
export async function runLiveWebSearch(
  queries: string[],
  deepseekKeyOverride?: string
): Promise<LiveSearchResult> {
  const checkedAt = new Date().toISOString();
  const normalizedQueries = Array.from(
    new Set(queries.map((q) => q.trim()).filter(Boolean))
  ).slice(0, MAX_QUERIES);

  if (normalizedQueries.length === 0) {
    return { snippets: [], sourceEngine: "none", checkedAt };
  }

  const deepseekKey =
    deepseekKeyOverride?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
  if (deepseekKey) {
    const deepseekSnippets = await runBatchSearch(normalizedQueries, (query) =>
      queryDeepSeekSearch(query, deepseekKey)
    );
    if (deepseekSnippets.length > 0) {
      return {
        snippets: deepseekSnippets,
        sourceEngine: "live-deepseek-search",
        checkedAt,
      };
    }
  }

  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    const tavilySnippets = await runBatchSearch(normalizedQueries, (query) =>
      queryTavilySearch(query, tavilyKey)
    );
    if (tavilySnippets.length > 0) {
      return {
        snippets: tavilySnippets,
        sourceEngine: "live-tavily-search",
        checkedAt,
      };
    }
  }

  return { snippets: [], sourceEngine: "none", checkedAt };
}

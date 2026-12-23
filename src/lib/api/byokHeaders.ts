import { UserApiKeysSchema, type UserApiKeys } from "@/types/travel";

const HEADER_BY_KEY: Record<keyof UserApiKeys, string> = {
  geminiApiKey: "x-gemini-key",
  geminiModel: "x-gemini-model",
  deepseekApiKey: "x-deepseek-key",
  serpApiKey: "x-serpapi-key",
  searchApiKey: "x-searchapi-key",
  apifyApiToken: "x-apify-key",
};

/** Reads the user's own provider keys from the request headers. */
export function readByokKeys(headers: Headers): UserApiKeys {
  const candidate = Object.fromEntries(
    Object.entries(HEADER_BY_KEY).map(([key, header]) => [
      key,
      headers.get(header)?.trim() || undefined,
    ])
  );
  const parsed = UserApiKeysSchema.safeParse(candidate);
  return parsed.success ? parsed.data : {};
}

/** Builds request headers that carry the user's own keys to our API routes. */
export function buildByokHeaders(keys: UserApiKeys): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  for (const [key, header] of Object.entries(HEADER_BY_KEY)) {
    const value = keys[key as keyof UserApiKeys]?.trim();
    if (value) headers[header] = value;
  }
  return headers;
}

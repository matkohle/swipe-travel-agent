import type { ProviderStatus, UserApiKeys } from "@/types/travel";

/**
 * True when Drift's server can do more than the built-in trips: someone is signed
 * in, and they or the server have at least one key. Otherwise the app must not ask
 * it, because the answer could only be a 401 or a hint about missing keys.
 */
export function canSearchLive(
  isSignedIn: boolean,
  keys: UserApiKeys,
  status: Pick<ProviderStatus, "configured" | "liveTravelEngines"> | null
): boolean {
  if (!isSignedIn) return false;
  const hasOwnKey = [
    keys.geminiApiKey,
    keys.deepseekApiKey,
    keys.serpApiKey,
    keys.searchApiKey,
    keys.apifyApiToken,
  ].some((key) => key?.trim());
  return (
    hasOwnKey ||
    Boolean(status?.configured.length || status?.liveTravelEngines.length)
  );
}

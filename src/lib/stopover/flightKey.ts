import type { ProviderStatus, UserApiKeys } from "@/types/travel";

/**
 * True when neither the user nor the server has a key for flight prices.
 * An unknown server status counts as "has a key": the API route then decides.
 */
export function needsFlightKey(
  keys: UserApiKeys,
  status: Pick<ProviderStatus, "liveTravelEngines"> | null
): boolean {
  if (keys.serpApiKey?.trim() || keys.searchApiKey?.trim() || !status) {
    return false;
  }
  return !status.liveTravelEngines.some(
    (engine) => engine === "serpapi" || engine === "searchapi"
  );
}

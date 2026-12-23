import { TravelProviderError } from "@/lib/search/providers/errors";
import type { SearchSession } from "@/lib/search/providers/session";
import {
  pickDiverseStayCandidates,
  searchStaySource,
} from "@/lib/search/providers/stays";
import {
  findLiveFlight,
  getFlightKey,
  type resolveEffectiveTravelKeys,
} from "@/lib/search/travelEngines";
import type { StopoverPriceSource } from "@/lib/stopover/optimizer";

/** Real fares and hotel rates from the user's travel data providers. */
export function createLivePriceSource(
  session: SearchSession,
  keys: ReturnType<typeof resolveEffectiveTravelKeys>
): StopoverPriceSource {
  return {
    kind: "live",
    callLimit: session.maxCalls,
    callsLeft: () => session.callsLeft,
    callsUsed: () => session.callsUsed,
    issues: () => session.issues,
    flight: (search) => findLiveFlight(session, keys, search),
    async stay(search) {
      for (const engine of ["serpapi", "searchapi"] as const) {
        const apiKey = getFlightKey(keys, engine);
        if (!apiKey) continue;
        try {
          const found = await searchStaySource(
            session,
            engine,
            apiKey,
            "hotels",
            search
          );
          // The cheapest of the well-rated picks, chosen the same way for every city.
          const stay = pickDiverseStayCandidates(
            found,
            Number.POSITIVE_INFINITY
          )[0];
          if (!stay) {
            throw new TravelProviderError({
              kind: "no-results",
              provider: engine,
            });
          }
          return {
            name: stay.name,
            totalPrice: stay.totalPrice,
            nights: search.nights,
            ...(stay.directListingUrl ? { url: stay.directListingUrl } : {}),
          };
        } catch (error) {
          if (!(error instanceof TravelProviderError)) throw error;
          session.report(error, "stays");
          if (error.kind === "no-results" || error.kind === "call-limit") break;
        }
      }
      return null;
    },
  };
}

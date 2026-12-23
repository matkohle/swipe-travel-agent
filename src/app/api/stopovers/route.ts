import { describeStopoverCities } from "@/lib/ai/stopoverReasons";
import { readByokKeys } from "@/lib/api/byokHeaders";
import { readSessionFromRequest } from "@/lib/auth/session";
import { SearchSession } from "@/lib/search/providers/session";
import { resolveEffectiveTravelKeys } from "@/lib/search/travelEngines";
import { createLivePriceSource } from "@/lib/stopover/livePrices";
import { optimizeStopover } from "@/lib/stopover/optimizer";
import { StopoverRequestSchema } from "@/types/travel";

export const maxDuration = 120;

/** Up to five rounds of searches run one after another. */
const SEARCH_DEADLINE_MS = 95_000;
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/** Compares a direct A to B trip with trips that stop somewhere on the way, using live prices. */
export async function POST(request: Request) {
  if (!readSessionFromRequest(request)) {
    return errorResponse("Sign in with Google required", 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = StopoverRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Invalid stopover request",
      400
    );
  }

  const byokKeys = readByokKeys(request.headers);
  const travelKeys = resolveEffectiveTravelKeys(byokKeys);
  if (!travelKeys.serpApiKey && !travelKeys.searchApiKey) {
    return errorResponse(
      "Live stopover prices need a SerpApi or SearchApi key. Add one in Profile → Keys, or turn on offline demo mode.",
      409
    );
  }

  const session = new SearchSession({ deadlineMs: SEARCH_DEADLINE_MS });
  try {
    const result = await optimizeStopover(
      parsed.data,
      createLivePriceSource(session, travelKeys),
      (places) => describeStopoverCities(places, byokKeys)
    );
    return Response.json(result, { headers: NO_STORE });
  } catch {
    console.error("[POST /api/stopovers] Unexpected error");
    return errorResponse("Could not compare stopovers", 500);
  }
}

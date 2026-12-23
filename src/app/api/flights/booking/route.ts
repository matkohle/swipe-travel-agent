import { readByokKeys } from "@/lib/api/byokHeaders";
import { readSessionFromRequest } from "@/lib/auth/session";
import {
  TravelProviderError,
  describeProviderError,
} from "@/lib/search/providers/errors";
import { resolveFlightBooking } from "@/lib/search/providers/googleFlights";
import { SearchSession } from "@/lib/search/providers/session";
import {
  getFlightKey,
  resolveEffectiveTravelKeys,
} from "@/lib/search/travelEngines";
import {
  FlightBookingLookupSchema,
  type FlightBookingResponse,
} from "@/types/travel";

export const maxDuration = 60;

/** Longest chain: three remaining flights to pick, the sellers, and one retry. */
const MAX_BOOKING_CALLS = 5;
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/** Turns the token of a found fare into a real booking link, on request only. */
export async function POST(request: Request) {
  if (!readSessionFromRequest(request)) {
    return errorResponse("Sign in with Google required", 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = FlightBookingLookupSchema.safeParse(body);
  if (!parsed.success) return errorResponse("Invalid booking request", 400);

  const apiKey = getFlightKey(
    resolveEffectiveTravelKeys(readByokKeys(request.headers)),
    parsed.data.provider
  );
  if (!apiKey) {
    return errorResponse(
      "The key that found this fare is no longer set. Add it in Profile → Advanced.",
      409
    );
  }

  const session = new SearchSession({ maxCalls: MAX_BOOKING_CALLS });
  try {
    const result = await resolveFlightBooking(session, apiKey, parsed.data);
    const payload: FlightBookingResponse = {
      ...result,
      searchesUsed: session.callsUsed,
    };
    return Response.json(payload, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof TravelProviderError) {
      return errorResponse(
        error.kind === "no-results"
          ? "This fare is no longer available to book directly."
          : describeProviderError(error, "flights"),
        502
      );
    }
    console.error("[POST /api/flights/booking] Unexpected error");
    return errorResponse("Could not load booking links", 500);
  }
}

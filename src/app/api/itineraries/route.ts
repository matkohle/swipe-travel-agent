import { readSessionFromRequest } from "@/lib/auth/session";
import { generateItineraries } from "@/lib/ai/providerRouter";
import { readByokKeys } from "@/lib/api/byokHeaders";
import { GenerateItinerariesRequestSchema } from "@/types/travel";

// AI generation (up to 40s) plus live pricing (up to 45s).
export const maxDuration = 120;

/**
 * Generates grounded travel itineraries from a validated TripBrief and taste profile.
 * Requires an active verified Google session cookie and supports per-request BYOK keys via headers.
 */
export async function POST(request: Request) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return Response.json(
      { error: "Sign in with Google required" },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body" },
      {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const parsed = GenerateItinerariesRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid trip request",
        issues: parsed.error.issues,
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const byokKeys = readByokKeys(request.headers);

  try {
    const result = await generateItineraries(parsed.data, byokKeys);
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[POST /api/itineraries] Unexpected error:", message);
    return Response.json(
      { error: "Failed to generate itineraries" },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}

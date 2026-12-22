import { generateItineraries } from "@/lib/ai/providerRouter";
import { GenerateItinerariesRequestSchema } from "@/types/travel";

export const maxDuration = 60;

/**
 * Generates grounded travel itineraries from a validated TripBrief and taste profile.
 */
export async function POST(request: Request) {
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

  try {
    const result = await generateItineraries(parsed.data);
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

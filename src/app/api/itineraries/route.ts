import { readSessionFromRequest } from "@/lib/auth/session";
import { generateItineraries } from "@/lib/ai/providerRouter";
import {
  GenerateItinerariesRequestSchema,
  UserApiKeysSchema,
  type UserApiKeys,
} from "@/types/travel";

export const maxDuration = 60;

function readHeaderValue(headers: Headers, name: string): string | undefined {
  const val = headers.get(name)?.trim();
  return val && val.length > 0 ? val : undefined;
}

function extractByokKeysFromHeaders(headers: Headers): UserApiKeys {
  const candidate = {
    geminiApiKey: readHeaderValue(headers, "x-gemini-key"),
    geminiModel: readHeaderValue(headers, "x-gemini-model"),
    deepseekApiKey: readHeaderValue(headers, "x-deepseek-key"),
    serpApiKey: readHeaderValue(headers, "x-serpapi-key"),
    searchApiKey: readHeaderValue(headers, "x-searchapi-key"),
    apifyApiToken: readHeaderValue(headers, "x-apify-key"),
  };

  const parsed = UserApiKeysSchema.safeParse(candidate);
  return parsed.success ? parsed.data : {};
}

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

  const byokKeys = extractByokKeysFromHeaders(request.headers);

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

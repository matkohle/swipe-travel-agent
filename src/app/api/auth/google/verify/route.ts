import { z } from "zod";
import {
  SessionConfigurationError,
  buildSessionSetCookieHeader,
  createSessionToken,
  isSessionSecretConfigured,
  verifyGoogleCredential,
} from "@/lib/auth/session";

const VerifyGoogleBodySchema = z.object({
  credential: z.string().trim().min(10),
  clientId: z.string().trim().optional(),
});

/**
 * Verifies a Google Identity Services ID token and issues an HttpOnly signed session cookie.
 */
export async function POST(request: Request) {
  if (!isSessionSecretConfigured()) {
    return Response.json(
      { error: new SessionConfigurationError().message },
      {
        status: 503,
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

  const parsed = VerifyGoogleBodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Missing or malformed Google credential" },
      {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  try {
    const user = await verifyGoogleCredential(
      parsed.data.credential,
      parsed.data.clientId
    );
    const token = createSessionToken(user);

    return Response.json(
      { authenticated: true, user },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildSessionSetCookieHeader(token, request),
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid Google credential";
    return Response.json(
      { error: message },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}

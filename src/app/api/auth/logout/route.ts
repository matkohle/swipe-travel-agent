import { buildSessionClearCookieHeader } from "@/lib/auth/session";

/**
 * Clears the Drift HttpOnly session cookie and signs the user out.
 */
export async function POST(request: Request) {
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": buildSessionClearCookieHeader(request),
        "Cache-Control": "no-store",
      },
    }
  );
}

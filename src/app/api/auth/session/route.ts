import { connection } from "next/server";
import {
  SESSION_SECRET_MISSING_CODE,
  getGoogleAuthConfig,
  isSessionSecretConfigured,
  readSessionFromRequest,
  resolveRequestOrigin,
} from "@/lib/auth/session";
import type { AuthSessionResponse } from "@/types/travel";

/**
 * Returns the active authenticated Google session and OAuth configuration for the current origin.
 */
export async function GET(request: Request) {
  await connection();

  const origin = resolveRequestOrigin(request);
  const user = readSessionFromRequest(request);
  const config = getGoogleAuthConfig(origin);

  const payload: AuthSessionResponse = {
    authenticated: Boolean(user),
    user,
    googleOAuthServerReady: config.googleOAuthServerReady,
    googleClientId: config.googleClientId,
    callbackUrl: config.callbackUrl,
    ...(isSessionSecretConfigured()
      ? {}
      : { configurationError: SESSION_SECRET_MISSING_CODE }),
  };

  return Response.json(payload, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

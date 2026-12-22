import {
  OAUTH_STATE_COOKIE_NAME,
  buildOAuthStateClearCookieHeader,
  buildSessionSetCookieHeader,
  createSessionToken,
  readCookieFromRequest,
  resolveRequestOrigin,
  verifyOAuthStateMatch,
} from "@/lib/auth/session";
import { GoogleUserSessionSchema } from "@/types/travel";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function redirectWithAuthError(
  origin: string,
  code: string,
  request: Request
): Response {
  const headers = new Headers({
    Location: `${origin}/?authError=${encodeURIComponent(code)}`,
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", buildOAuthStateClearCookieHeader(request));
  return new Response(null, { status: 302, headers });
}

/**
 * Handles the Google OAuth 2.0 callback, exchanges the authorization code,
 * verifies Google account email ownership, and sets an HttpOnly signed session cookie.
 */
export async function GET(request: Request) {
  const origin = resolveRequestOrigin(request);
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return redirectWithAuthError(origin, "oauth_not_configured", request);
  }

  const requestUrl = new URL(request.url);
  const oauthError = requestUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithAuthError(origin, "oauth_denied", request);
  }

  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");
  const cookieState = readCookieFromRequest(request, OAUTH_STATE_COOKIE_NAME);

  if (!code || !verifyOAuthStateMatch(state, cookieState)) {
    return redirectWithAuthError(origin, "oauth_invalid_state", request);
  }

  const redirectUri = `${origin}/api/auth/callback/google`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!tokenRes.ok) {
      return redirectWithAuthError(origin, "oauth_token_exchange_failed", request);
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return redirectWithAuthError(origin, "oauth_missing_access_token", request);
    }

    const userInfoRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!userInfoRes.ok) {
      return redirectWithAuthError(origin, "oauth_userinfo_failed", request);
    }

    const userInfo = (await userInfoRes.json()) as GoogleUserInfoResponse;
    if (
      !userInfo.sub ||
      !userInfo.email ||
      userInfo.email_verified !== true
    ) {
      return redirectWithAuthError(origin, "oauth_email_not_verified", request);
    }

    let pictureUrl: string | undefined;
    if (userInfo.picture) {
      try {
        const parsedPic = new URL(userInfo.picture);
        if (parsedPic.protocol === "https:") {
          pictureUrl = parsedPic.toString();
        }
      } catch {
        pictureUrl = undefined;
      }
    }

    const user = GoogleUserSessionSchema.parse({
      id: userInfo.sub,
      email: userInfo.email,
      name: userInfo.name?.trim() || userInfo.email.split("@")[0] || "Traveler",
      ...(pictureUrl ? { picture: pictureUrl } : {}),
      emailVerified: true,
      authMethod: "oauth",
    });

    const sessionToken = createSessionToken(user);
    const headers = new Headers({
      Location: `${origin}/`,
      "Cache-Control": "no-store",
    });
    headers.append("Set-Cookie", buildSessionSetCookieHeader(sessionToken, request));
    headers.append("Set-Cookie", buildOAuthStateClearCookieHeader(request));

    return new Response(null, { status: 302, headers });
  } catch (error) {
    console.error("[GET /api/auth/callback/google] OAuth callback failed:", error);
    return redirectWithAuthError(origin, "oauth_callback_error", request);
  }
}

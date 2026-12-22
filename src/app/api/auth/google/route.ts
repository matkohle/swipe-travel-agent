import {
  buildOAuthStateSetCookieHeader,
  generateOAuthState,
  resolveRequestOrigin,
} from "@/lib/auth/session";

/**
 * Initiates Google OAuth 2.0 authorization code flow when server OAuth credentials are configured.
 */
export async function GET(request: Request) {
  const origin = resolveRequestOrigin(request);
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${origin}/?authError=oauth_not_configured`,
        "Cache-Control": "no-store",
      },
    });
  }

  const state = generateOAuthState();
  const redirectUri = `${origin}/api/auth/callback/google`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  return new Response(null, {
    status: 302,
    headers: {
      Location: authUrl.toString(),
      "Set-Cookie": buildOAuthStateSetCookieHeader(state, request),
      "Cache-Control": "no-store",
    },
  });
}

import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import {
  GoogleUserSessionSchema,
  type GoogleUserSession,
} from "@/types/travel";

export const SESSION_COOKIE_NAME = "drift_session";
export const OAUTH_STATE_COOKIE_NAME = "drift_oauth_state";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days (604800s)
const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

interface SignedSessionPayload {
  user: GoogleUserSession;
  exp: number;
}

/** Error code sent to the client when sessions cannot be signed on this deployment. */
export const SESSION_SECRET_MISSING_CODE = "session_secret_missing";

export class SessionConfigurationError extends Error {
  constructor() {
    super(
      "Sign-in is disabled: AUTH_SECRET is not set on this deployment. Set it to a long random value (openssl rand -base64 32) and redeploy."
    );
    this.name = "SessionConfigurationError";
  }
}

// Route bundles and dev hot reloads can each evaluate this module again, so
// per-process state lives on globalThis rather than in module scope.
const processState = globalThis as typeof globalThis & {
  __driftDevSessionSecret?: string;
  __driftSessionSecretNotice?: boolean;
};

function logSecretNoticeOnce(log: () => void): void {
  if (processState.__driftSessionSecretNotice) return;
  processState.__driftSessionSecretNotice = true;
  log();
}

/**
 * Resolves the session signing secret, or null when none is configured.
 * There is deliberately no constant fallback: anyone who can read the source
 * could use it to forge sessions.
 */
function resolveSessionSecret(): string | null {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;

  const isLocal =
    process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

  // Deprecated: keeps deployments that predate AUTH_SECRET, and their active
  // sessions, working.
  const legacyName = process.env.GOOGLE_CLIENT_SECRET?.trim()
    ? "GOOGLE_CLIENT_SECRET"
    : process.env.GEMINI_API_KEY?.trim()
      ? "GEMINI_API_KEY"
      : null;
  if (legacyName) {
    if (!isLocal) {
      logSecretNoticeOnce(() =>
        console.warn(
          `[auth] AUTH_SECRET is not set; signing sessions with a key derived from ${legacyName}. This is deprecated, and rotating ${legacyName} signs everyone out. Set AUTH_SECRET.`
        )
      );
    }
    const seed = process.env[legacyName]?.trim() ?? "";
    return createHash("sha256").update(seed).digest("hex");
  }

  if (isLocal) {
    processState.__driftDevSessionSecret ??= randomBytes(32).toString("hex");
    return processState.__driftDevSessionSecret;
  }

  logSecretNoticeOnce(() =>
    console.error(`[auth] ${new SessionConfigurationError().message}`)
  );
  return null;
}

/**
 * Reports whether this deployment has a secret to sign and verify sessions with.
 */
export function isSessionSecretConfigured(): boolean {
  return resolveSessionSecret() !== null;
}

function signEncodedPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isSecureCookieEnvironment(request?: Request): boolean {
  if (request) {
    const origin = resolveRequestOrigin(request);
    return origin.startsWith("https://");
  }
  return process.env.NODE_ENV === "production";
}

/**
 * Creates an HMAC-SHA256 signed 7-day session token encoding the Google user session.
 * Throws SessionConfigurationError when no signing secret is configured.
 */
export function createSessionToken(user: GoogleUserSession): string {
  const secret = resolveSessionSecret();
  if (!secret) throw new SessionConfigurationError();

  const validatedUser = GoogleUserSessionSchema.parse(user);
  const payload: SignedSessionPayload = {
    user: validatedUser,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signEncodedPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC-signed session token and returns the authenticated user or null.
 * Every token is rejected when no signing secret is configured.
 */
export function verifySessionToken(
  token?: string | null
): GoogleUserSession | null {
  if (!token || typeof token !== "string") return null;

  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!encodedPayload || !signature || signature.includes(".")) {
    return null;
  }

  const secret = resolveSessionSecret();
  if (!secret) return null;

  const expectedSignature = signEncodedPayload(encodedPayload, secret);
  if (!constantTimeEquals(signature, expectedSignature)) {
    return null;
  }

  try {
    const rawJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const parsed = JSON.parse(rawJson) as Partial<SignedSessionPayload>;

    if (
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    const validatedUser = GoogleUserSessionSchema.safeParse(parsed.user);
    return validatedUser.success ? validatedUser.data : null;
  } catch {
    return null;
  }
}

/**
 * Parses a standard HTTP Cookie header into key/value pairs without throwing on malformed segments.
 */
export function parseCookieHeader(
  cookieHeader: string | null
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) continue;

    const name = pair.slice(0, eqIndex).trim();
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (!name) continue;

    try {
      result[name] = decodeURIComponent(rawValue);
    } catch {
      result[name] = rawValue;
    }
  }

  return result;
}

/**
 * Reads a named cookie from an incoming Request.
 */
export function readCookieFromRequest(
  request: Request,
  cookieName: string
): string | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const value = cookies[cookieName];
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Extracts and verifies the authenticated Google user session from the request's Cookie header.
 */
export function readSessionFromRequest(
  request: Request
): GoogleUserSession | null {
  const token = readCookieFromRequest(request, SESSION_COOKIE_NAME);
  return verifySessionToken(token);
}

/**
 * Formats the HttpOnly Set-Cookie header for an active 7-day Drift session.
 */
export function buildSessionSetCookieHeader(
  token: string,
  request?: Request
): string {
  const secureFlag = isSecureCookieEnvironment(request) ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`;
}

/**
 * Formats the Set-Cookie header that clears the Drift session cookie.
 */
export function buildSessionClearCookieHeader(request?: Request): string {
  const secureFlag = isSecureCookieEnvironment(request) ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`;
}

/**
 * Generates a cryptographically random OAuth CSRF state parameter.
 */
export function generateOAuthState(): string {
  return randomBytes(24).toString("hex");
}

/**
 * Formats the short-lived HttpOnly Set-Cookie header for Google OAuth CSRF state.
 */
export function buildOAuthStateSetCookieHeader(
  state: string,
  request?: Request
): string {
  const secureFlag = isSecureCookieEnvironment(request) ? "; Secure" : "";
  return `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(
    state
  )}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${OAUTH_STATE_TTL_SECONDS}${secureFlag}`;
}

/**
 * Formats the Set-Cookie header that clears the temporary OAuth state cookie.
 */
export function buildOAuthStateClearCookieHeader(request?: Request): string {
  const secureFlag = isSecureCookieEnvironment(request) ? "; Secure" : "";
  return `${OAUTH_STATE_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`;
}

/**
 * Compares an OAuth state query parameter against the stored state cookie in constant time.
 */
export function verifyOAuthStateMatch(
  queryState: string | null,
  cookieState: string | null
): boolean {
  if (!queryState || !cookieState) return false;
  return constantTimeEquals(queryState, cookieState);
}

/**
 * Derives the public request origin cleanly behind proxies or on localhost.
 */
export function resolveRequestOrigin(request: Request): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host =
    forwardedHost || request.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (host) {
    const isLocalHost =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");
    const proto = forwardedProto || (isLocalHost ? "http" : "https");
    return `${proto}://${host}`;
  }

  return new URL(request.url).origin;
}

function isValidGoogleClientId(clientId?: string | null): clientId is string {
  if (!clientId) return false;
  const trimmed = clientId.trim();
  return (
    trimmed.length > ".apps.googleusercontent.com".length &&
    trimmed.endsWith(".apps.googleusercontent.com") &&
    !/\s/.test(trimmed)
  );
}

/**
 * Verifies a Google Identity Services ID token cryptographically via google-auth-library.
 */
export async function verifyGoogleCredential(
  idToken: string,
  clientIdOverride?: string
): Promise<GoogleUserSession> {
  const cleanToken = idToken?.trim();
  if (!cleanToken) {
    throw new Error("Missing Google ID token.");
  }

  const serverClientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

  let audience: string;
  if (serverClientId) {
    audience = serverClientId;
  } else if (isValidGoogleClientId(clientIdOverride)) {
    audience = clientIdOverride.trim();
  } else {
    throw new Error(
      "Google Client ID is not configured on the server and no valid clientId was provided."
    );
  }

  const client = new OAuth2Client(audience);
  const ticket = await client.verifyIdToken({
    idToken: cleanToken,
    audience,
  });

  const payload = ticket.getPayload();
  if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
    throw new Error("Google credential does not contain a verified email.");
  }

  const fallbackName = payload.email.split("@")[0] || "Drift Traveler";
  let pictureUrl: string | undefined;
  if (payload.picture) {
    try {
      const parsedPicture = new URL(payload.picture);
      if (parsedPicture.protocol === "https:") {
        pictureUrl = parsedPicture.toString();
      }
    } catch {
      pictureUrl = undefined;
    }
  }

  return GoogleUserSessionSchema.parse({
    id: payload.sub,
    email: payload.email,
    name: payload.name?.trim() || fallbackName,
    ...(pictureUrl ? { picture: pictureUrl } : {}),
    emailVerified: true,
    authMethod: "gis",
  });
}

/**
 * Reports public Google OAuth & GIS configuration for client session initialization.
 */
export function getGoogleAuthConfig(origin?: string): {
  googleOAuthServerReady: boolean;
  googleClientId: string | null;
  callbackUrl: string;
} {
  const googleClientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
    null;

  const googleOAuthServerReady = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  const normalizedOrigin = origin ? origin.replace(/\/+$/, "") : "";

  return {
    googleOAuthServerReady,
    googleClientId,
    callbackUrl: `${normalizedOrigin}/api/auth/callback/google`,
  };
}

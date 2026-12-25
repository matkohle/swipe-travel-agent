import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/*
 * Encrypts what Drift stores for an account. The database only ever sees the result, and
 * the secret for it is kept apart from the database, in the settings of the server.
 */

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

const deriveKey = (secret: string, purpose: string) =>
  Buffer.from(hkdfSync("sha256", secret, "drift-key-vault", purpose, 32));

/** The name of a record. Says nothing about whose it is without the secret. */
export const recordName = (secret: string, userId: string): string =>
  `drift:keys:${createHmac("sha256", deriveKey(secret, "name")).update(userId).digest("base64url")}`;

/** Bound to its name, so that a record copied to another account cannot be opened there. */
export function seal(secret: string, name: string, text: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret, "content"), iv);
  cipher.setAAD(Buffer.from(name));
  const content = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, Buffer.concat([iv, cipher.getAuthTag(), content]).toString("base64url")].join(".");
}

/** Null if it was changed, belongs to another account or was made with another secret. */
export function open(secret: string, name: string, sealed: string): string | null {
  const [version, body, ...rest] = sealed.split(".");
  if (version !== VERSION || !body || rest.length > 0) return null;
  const bytes = Buffer.from(body, "base64url");
  if (bytes.length < IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      deriveKey(secret, "content"),
      bytes.subarray(0, IV_BYTES),
      { authTagLength: TAG_BYTES }
    );
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

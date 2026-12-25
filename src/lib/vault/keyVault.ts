import { randomUUID } from "node:crypto";
import { open, recordName, seal } from "@/lib/vault/seal";
import { VaultStateSchema, type VaultState } from "@/lib/vault/types";
import type { UserApiKeys } from "@/types/travel";

const MIN_SECRET_LENGTH = 32;
const TIMEOUT_MS = 5000;
/** Counts from the last time a device opened Drift. */
const KEEP_SECONDS = 400 * 24 * 60 * 60;

/** Says only what went wrong in general, never what was sent or stored. */
export class KeyVaultError extends Error {}

interface VaultConfig {
  secret: string;
  url: string;
  token: string;
}

/**
 * Null unless everything is set up. Without a Google client ID of its own, the server would
 * accept sign-ins meant for other sites, which is not enough to hand out keys.
 */
function readConfig(): VaultConfig | null {
  const read = (...names: string[]) =>
    names.map((name) => process.env[name]?.trim()).find(Boolean) ?? "";
  const secret = read("KEY_VAULT_SECRET");
  const url = read("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL");
  const token = read("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");
  const hasOwnSignIn = read("GOOGLE_CLIENT_ID", "NEXT_PUBLIC_GOOGLE_CLIENT_ID") !== "";
  if (secret.length < MIN_SECRET_LENGTH || !url.startsWith("https://") || !token || !hasOwnSignIn) {
    return null;
  }
  return { secret, url, token };
}

/** One command for Upstash Redis. It goes in the body, so nothing of it is in a URL. */
async function run({ url, token }: VaultConfig, command: Array<string | number>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new KeyVaultError("database not reachable");
  }
  if (!response.ok) throw new KeyVaultError(`database answered ${response.status}`);
  const body = (await response.json().catch(() => null)) as { result?: unknown } | null;
  if (!body || !("result" in body)) throw new KeyVaultError("database answer not readable");
  return body.result;
}

async function write(config: VaultConfig, userId: string, state: VaultState): Promise<VaultState> {
  const name = recordName(config.secret, userId);
  const sealed = seal(config.secret, name, JSON.stringify(state));
  await run(config, ["SET", name, sealed, "EX", KEEP_SECONDS]);
  return state;
}

export async function readKeyVault(userId: string): Promise<VaultState> {
  const config = readConfig();
  if (!config) return { state: "unavailable" };
  const name = recordName(config.secret, userId);
  const sealed = await run(config, ["GETEX", name, "EX", KEEP_SECONDS]);
  if (sealed === null) return { state: "none" };
  const text = typeof sealed === "string" ? open(config.secret, name, sealed) : null;
  // After the secret was changed nothing can be read any more, so people store their keys anew.
  if (text === null) return { state: "none" };
  const parsed = VaultStateSchema.safeParse(JSON.parse(text));
  return parsed.success ? parsed.data : { state: "none" };
}

/** Returns what is stored now. That is not `keys` if another device was faster. */
export async function saveKeyVault(
  userId: string,
  keys: UserApiKeys,
  base: string | null
): Promise<{ isSaved: boolean; now: VaultState }> {
  const config = readConfig();
  if (!config) return { isSaved: false, now: { state: "unavailable" } };
  const before = await readKeyVault(userId);
  const known = before.state === "saved" ? before.version : null;
  if (known !== base) return { isSaved: false, now: before };
  const now = await write(config, userId, { state: "saved", version: randomUUID(), keys });
  return { isSaved: true, now };
}

export async function deleteKeyVault(userId: string): Promise<VaultState> {
  const config = readConfig();
  if (!config) return { state: "unavailable" };
  const name = recordName(config.secret, userId);
  const sealed = seal(config.secret, name, JSON.stringify({ state: "deleted" }));
  // XX: whoever never stored a key gets no record now either.
  const wasThere = await run(config, ["SET", name, sealed, "XX", "EX", KEEP_SECONDS]);
  return { state: wasThere === null ? "none" : "deleted" };
}

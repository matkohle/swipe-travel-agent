import { z } from "zod";
import {
  getScopedStorageKey,
  readStoredJson,
  removeStoredKey,
  writeStoredJson,
} from "@/lib/preferences/storage";
import { VaultStateSchema, type VaultState } from "@/lib/vault/types";
import type { UserApiKeys } from "@/types/travel";

/** What this device knows about the keys in the account. */
const SyncMarkSchema = z.object({
  version: z.string(),
  /** The keys changed here and the account does not know it yet. */
  isDirty: z.boolean(),
});
export type SyncMark = z.infer<typeof SyncMarkSchema>;

export function loadSyncMark(email: string): SyncMark | null {
  const stored = SyncMarkSchema.safeParse(readStoredJson(getScopedStorageKey("keySync", email)));
  return stored.success ? stored.data : null;
}

export function saveSyncMark(mark: SyncMark | null, email: string): void {
  const key = getScopedStorageKey("keySync", email);
  if (mark) writeStoredJson(key, mark);
  else removeStoredKey(key);
}

export interface SyncPlan {
  keys: UserApiKeys;
  mark: SyncMark | null;
  /** The account should get `keys`. */
  shouldUpload: boolean;
}

/** Brings the keys of this device and of the account together. */
export function planSync(
  account: VaultState,
  local: UserApiKeys,
  mark: SyncMark | null
): SyncPlan {
  if (account.state === "unavailable") return { keys: local, mark, shouldUpload: false };
  // Deleted on another device, so also here. Keys that were only ever here stay.
  if (account.state === "deleted") {
    return { keys: mark ? {} : local, mark: null, shouldUpload: false };
  }
  if (account.state === "none") return { keys: local, mark: null, shouldUpload: false };

  const { version, keys } = account;
  if (mark) {
    const isOwnChange = mark.isDirty && mark.version === version;
    return isOwnChange
      ? { keys: local, mark, shouldUpload: true }
      : { keys, mark: { version, isDirty: false }, shouldUpload: false };
  }
  // The first time on this device: nothing that is already here gets lost.
  const joined = { ...local, ...keys };
  const hasMore = Object.keys(joined).length > Object.keys(keys).length;
  return { keys: joined, mark: { version, isDirty: hasMore }, shouldUpload: hasMore };
}

const TIMEOUT_MS = 6000;

/** Null if the account cannot be asked right now. `isRefused` if another device was faster. */
async function ask(init: RequestInit): Promise<{ account: VaultState; isRefused: boolean } | null> {
  try {
    const response = await fetch("/api/key-vault", {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok && response.status !== 409) return null;
    const account = VaultStateSchema.safeParse(await response.json());
    return account.success ? { account: account.data, isRefused: !response.ok } : null;
  } catch {
    return null;
  }
}

export const fetchAccountKeys = async (): Promise<VaultState | null> =>
  (await ask({ method: "GET" }))?.account ?? null;

export const storeAccountKeys = (keys: UserApiKeys, base: string | null) =>
  ask({
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keys, base }),
  });

/** True once nothing is stored in the account any more. */
export const deleteAccountKeys = async (): Promise<boolean> =>
  (await ask({ method: "DELETE" })) !== null;

import { z } from "zod";

const KeySchema = z.string().trim().max(500).optional();

/** The keys of one person as they go to the server and back. */
export const VaultKeysSchema = z.strictObject({
  geminiApiKey: KeySchema,
  geminiModel: KeySchema,
  deepseekApiKey: KeySchema,
  serpApiKey: KeySchema,
  searchApiKey: KeySchema,
  apifyApiToken: KeySchema,
});

/**
 * What the account holds. "deleted" is remembered for a while, so that the other devices
 * can tell a deletion from an account that never stored anything.
 */
export const VaultStateSchema = z.discriminatedUnion("state", [
  /** This server has no database for keys. */
  z.object({ state: z.literal("unavailable") }),
  z.object({ state: z.literal("none") }),
  z.object({ state: z.literal("deleted") }),
  z.object({ state: z.literal("saved"), version: z.string().min(1), keys: VaultKeysSchema }),
]);
export type VaultState = z.infer<typeof VaultStateSchema>;

export const VaultSaveSchema = z.strictObject({
  keys: VaultKeysSchema,
  /** The version this device knew. Null when the person has just switched storing on. */
  base: z.string().nullable(),
});

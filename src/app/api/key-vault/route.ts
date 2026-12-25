import { readSessionFromRequest } from "@/lib/auth/session";
import { deleteKeyVault, KeyVaultError, readKeyVault, saveKeyVault } from "@/lib/vault/keyVault";
import { VaultSaveSchema } from "@/lib/vault/types";

const MAX_BODY_LENGTH = 5000;

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Runs for the signed-in person only. What is logged never holds a key or a name. */
async function forPerson(
  request: Request,
  task: (userId: string) => Promise<Response>
): Promise<Response> {
  const user = readSessionFromRequest(request);
  if (!user) return reply({ error: "Sign in first." }, 401);
  try {
    return await task(user.id);
  } catch (error) {
    const reason = error instanceof KeyVaultError ? error.message : "unexpected error";
    console.error(`[${request.method} /api/key-vault] ${reason}`);
    return reply({ error: "Drift cannot reach your stored keys right now." }, 503);
  }
}

/** The keys this person has stored in their account, for their other devices. */
export const GET = (request: Request) =>
  forPerson(request, async (userId) => reply(await readKeyVault(userId)));

export const PUT = (request: Request) =>
  forPerson(request, async (userId) => {
    const text = await request.text();
    let body: unknown = null;
    try {
      if (text.length <= MAX_BODY_LENGTH) body = JSON.parse(text);
    } catch {
      // Answered below
    }
    const parsed = VaultSaveSchema.safeParse(body);
    if (!parsed.success) return reply({ error: "These keys cannot be stored." }, 400);
    const { isSaved, now } = await saveKeyVault(userId, parsed.data.keys, parsed.data.base);
    return reply(now, isSaved || now.state === "unavailable" ? 200 : 409);
  });

export const DELETE = (request: Request) =>
  forPerson(request, async (userId) => reply(await deleteKeyVault(userId)));

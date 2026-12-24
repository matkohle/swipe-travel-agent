import { readSessionFromRequest } from "@/lib/auth/session";
import { findLayovers } from "@/lib/layover/findLayovers";
import { LayoverRequestSchema } from "@/lib/layover/types";
import { searchKiwi } from "@/lib/search/open/kiwi";
import { OpenServerError } from "@/lib/search/open/mcp";

export const maxDuration = 120;

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Stops on the way from A to B with real fares from Kiwi.com. */
export async function POST(request: Request) {
  if (!readSessionFromRequest(request)) {
    return reply({ error: "Sign in with Google to compare layovers." }, 401);
  }
  const parsed = LayoverRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues[0]?.message ?? "Please check your inputs." },
      400
    );
  }
  try {
    const result = await findLayovers(parsed.data, searchKiwi);
    return result
      ? reply(result)
      : reply({ error: "Kiwi.com has no flight for this route in these days." }, 404);
  } catch (error) {
    if (error instanceof OpenServerError) {
      return reply(
        { error: "Kiwi.com is not answering right now. Please try again in a minute." },
        503
      );
    }
    console.error("[POST /api/layovers] Unexpected error");
    return reply({ error: "Could not compare layovers." }, 500);
  }
}

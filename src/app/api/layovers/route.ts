import { readSessionFromRequest } from "@/lib/auth/session";
import { findLayovers } from "@/lib/layover/findLayovers";
import { LayoverRequestSchema, type LayoverUpdate } from "@/lib/layover/types";
import { searchKiwi } from "@/lib/search/open/kiwi";
import { OpenServerError } from "@/lib/search/open/mcp";

export const maxDuration = 120;

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Stops on the way from A to B with real fares from Kiwi.com, one line of JSON per update. */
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
  const encoder = new TextEncoder();
  let isGone = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (update: LayoverUpdate) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(update)}\n`));
        } catch {
          isGone = true;
        }
      };
      try {
        const result = await findLayovers(
          parsed.data,
          // Nobody needs further searches once the person went back to the form.
          async (search) => (isGone || request.signal.aborted ? [] : searchKiwi(search)),
          (soFar) => send({ result: soFar, isDone: false })
        );
        send(
          result
            ? { result, isDone: true }
            : { error: "Kiwi.com has no flight for this route in these days." }
        );
      } catch (error) {
        if (!(error instanceof OpenServerError)) {
          console.error("[POST /api/layovers] Unexpected error");
        }
        send({
          error:
            !(error instanceof OpenServerError)
              ? "Could not compare layovers."
              : error.reason === "limited"
                ? "Kiwi.com wants Drift to ask less often. Please try again in a few minutes."
                : "Kiwi.com is not answering right now. Please try again in a minute.",
        });
      }
      try {
        controller.close();
      } catch {
        // Already closed by the other side
      }
    },
    cancel() {
      isGone = true;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform" },
  });
}

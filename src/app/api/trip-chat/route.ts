import { z } from "zod";
import { NoModelKeyError } from "@/lib/ai/askModel";
import { sanitizeProviderError } from "@/lib/ai/providerRouter";
import { readByokKeys } from "@/lib/api/byokHeaders";
import { readSessionFromRequest } from "@/lib/auth/session";
import { chatAboutTrip } from "@/lib/trip/chat";
import { AIProviderChoiceSchema, ItineraryCardSchema } from "@/types/travel";

export const maxDuration = 120;

const RequestSchema = z.object({
  card: ItineraryCardSchema,
  provider: AIProviderChoiceSchema.optional(),
  turns: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().min(1).max(2000),
      })
    )
    .min(1)
    .max(30)
    .refine((turns) => turns.at(-1)?.role === "user"),
});

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Answers a question about a trip with the person's own AI key. */
export async function POST(request: Request) {
  if (!readSessionFromRequest(request)) return reply({ error: "Sign in first." }, 401);
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Drift could not read this message." }, 400);
  try {
    return reply(
      await chatAboutTrip({ ...parsed.data, keys: readByokKeys(request.headers) })
    );
  } catch (error) {
    if (error instanceof NoModelKeyError) return reply({ error: error.message }, 409);
    console.error("[POST /api/trip-chat]", sanitizeProviderError(error));
    return reply({ error: "Your AI model did not give a usable answer. Please try again." }, 502);
  }
}

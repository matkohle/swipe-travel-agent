import { z } from "zod";
import { readByokKeys } from "@/lib/api/byokHeaders";
import { readSessionFromRequest } from "@/lib/auth/session";
import { checkPrices } from "@/lib/trip/checkPrices";
import { ItineraryCardSchema } from "@/types/travel";

export const maxDuration = 60;

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Looks up the real flight and hotel prices of one trip. */
export async function POST(request: Request) {
  if (!readSessionFromRequest(request)) return reply({ error: "Sign in first." }, 401);
  const parsed = z
    .object({ card: ItineraryCardSchema })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid trip." }, 400);
  try {
    return reply({
      card: await checkPrices(parsed.data.card, readByokKeys(request.headers)),
    });
  } catch {
    console.error("[POST /api/trip-prices] Unexpected error");
    return reply({ error: "Could not check the prices." }, 500);
  }
}

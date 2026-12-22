import { connection } from "next/server";
import { getProviderStatus } from "@/lib/ai/providerRouter";

/**
 * Returns live AI provider, travel engine, and Google OAuth availability per request.
 */
export async function GET() {
  await connection();

  return Response.json(getProviderStatus(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

import { z } from "zod";
import { AIRPORTS, type AirportOption } from "@/lib/constants/airports";
import { nearbyAirports } from "@/lib/preferences/nearbyAirports";

const AnswerSchema = z.object({ iata: z.string().nullable() });
/** Nobody should wait long for a guess. */
const TIMEOUT_MS = 2000;

/**
 * Where a person probably starts, until they choose an airport themselves: near their IP
 * address, or else near the city of their time zone.
 */
export async function guessStartAirport(): Promise<AirportOption> {
  try {
    const response = await fetch("/api/nearest-airport", {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const { iata } = AnswerSchema.parse(await response.json());
    const airport = AIRPORTS.find((option) => option.iata === iata);
    if (airport) return airport;
  } catch {
    // The time zone is good enough
  }
  return nearbyAirports(Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", 1)[0];
}

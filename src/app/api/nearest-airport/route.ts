import { nearestAirport } from "@/lib/preferences/nearbyAirports";

/** A missing or empty header is not the point 0, 0. */
const readNumber = (request: Request, name: string) => {
  const text = request.headers.get(name)?.trim();
  return text ? Number(text) : Number.NaN;
};

/**
 * The airport closest to where the visitor's IP address is registered, as Vercel tells it
 * with each request. Null if unknown. Neither the address nor the place is kept.
 */
export function GET(request: Request) {
  const airport = nearestAirport({
    lat: readNumber(request, "x-vercel-ip-latitude"),
    lon: readNumber(request, "x-vercel-ip-longitude"),
  });
  return Response.json(
    { iata: airport?.iata ?? null },
    { headers: { "Cache-Control": "no-store" } }
  );
}

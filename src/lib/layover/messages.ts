import { OpenServerError } from "@/lib/search/open/mcp";

export const NO_FLIGHT_MESSAGE = "Kiwi.com has no flight for this route in these days.";

/** What to tell somebody whose layover search came to nothing. */
export function describeLayoverError(error: unknown): string {
  if (!(error instanceof OpenServerError)) return "Could not compare layovers.";
  return error.reason === "limited"
    ? "Kiwi.com wants Drift to ask less often. Please try again in a few minutes."
    : "Kiwi.com is not answering right now. Please try again in a minute.";
}

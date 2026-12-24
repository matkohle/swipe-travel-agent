import OpenAI from "openai";
import { resolveTripDates } from "@/lib/booking/links";
import {
  buildItineraryPrompt,
  filterValidUniqueItineraries,
  parseRawModelItineraries,
} from "@/lib/ai/prompts";
import type { DestinationIdea } from "@/lib/ai/exploreDestinations";
import { runLiveWebSearch } from "@/lib/search/liveSearch";
import {
  REGION_LABELS,
  TRIP_KIND_LABELS,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type GroundingMode,
  type TripBrief,
} from "@/types/travel";

const DEEPSEEK_TIMEOUT_MS = 40_000;
/** Replaces "deepseek-chat", which DeepSeek discontinued on 2026-07-24. */
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";
/** Thinking is on by default for this model and could exceed our timeouts. */
export const DEEPSEEK_WITHOUT_THINKING = {
  thinking: { type: "disabled" as const },
};

export interface DeepSeekProviderOptions {
  apiKeyOverride?: string;
  modelOverride?: string;
  candidateCount?: number;
  only?: DestinationIdea[];
}

export type DeepSeekGenerateResult = GenerateItinerariesResponse & {
  modelUsed: string;
};

function buildSearchQueries(
  brief: TripBrief,
  resolvedDates: { startDate: string; endDate: string; durationDays: number }
): string[] {
  const regionLabel =
    brief.preferredRegion === "anywhere"
      ? "international city destinations"
      : REGION_LABELS[brief.preferredRegion];

  const stylesLabel =
    brief.tripKinds.length > 0
      ? brief.tripKinds
          .slice(0, 3)
          .map((kind) => TRIP_KIND_LABELS[kind])
          .join(" ")
      : "city culture food";

  const flightQuery = `round trip flights from ${brief.originCity} ${brief.originIata} to ${regionLabel} ${resolvedDates.startDate} to ${resolvedDates.endDate} average fare ${brief.currency}`;
  const stayQuery = `best boutique hotels airbnb neighborhood nightly rates ${regionLabel} ${resolvedDates.startDate.slice(0, 7)} ${brief.currency}`;
  const directListingQuery = `site:airbnb.com/rooms ${regionLabel} ${stylesLabel}`;
  const activityQuery = brief.includeActivities
    ? `top ${stylesLabel} experiences tours ticket prices ${regionLabel} ${brief.currency}`
    : `best ${stylesLabel} walkable neighborhoods architecture cafes ${regionLabel}`;

  return [flightQuery, stayQuery, directListingQuery, activityQuery];
}

/**
 * Generates travel itineraries using DeepSeek Chat Completions grounded by live web search snippets.
 */
export async function generateWithDeepSeek(
  req: GenerateItinerariesRequest,
  options: DeepSeekProviderOptions = {}
): Promise<DeepSeekGenerateResult> {
  const apiKey =
    options.apiKeyOverride?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured.");
  }

  const model =
    options.modelOverride?.trim() ||
    process.env.DEEPSEEK_MODEL?.trim() ||
    DEFAULT_DEEPSEEK_MODEL;
  const resolvedDates = resolveTripDates(req.brief);

  const queries = buildSearchQueries(req.brief, resolvedDates);
  const searchResult = await runLiveWebSearch(queries, apiKey);

  const { systemInstruction, userPrompt } = buildItineraryPrompt(
    req,
    resolvedDates,
    searchResult.snippets,
    { requestedCount: options.candidateCount, only: options.only }
  );

  const client = new OpenAI({
    baseURL: "https://api.deepseek.com",
    apiKey,
    timeout: DEEPSEEK_TIMEOUT_MS,
    maxRetries: 1,
  });

  const completion = await client.chat.completions.create(
    {
      model,
      temperature: 0.7,
      ...DEEPSEEK_WITHOUT_THINKING,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt },
      ],
    },
    { signal: AbortSignal.timeout(DEEPSEEK_TIMEOUT_MS) }
  );

  const rawText = completion.choices[0]?.message?.content?.trim() ?? "";
  if (!rawText) {
    throw new Error("DeepSeek returned an empty response.");
  }

  const hasGroundedPricing = searchResult.snippets.length > 0;
  const groundingMode: GroundingMode =
    searchResult.sourceEngine === "live-tavily-search"
      ? "live-tavily-search"
      : "live-deepseek-search";

  const sources = searchResult.snippets.map((snippet) => ({
    title: snippet.title,
    url: snippet.url,
  }));

  const parsed = parseRawModelItineraries(rawText, req.brief, {
    providerUsed: "deepseek",
    groundingMode,
    sources,
  });

  const itineraries = filterValidUniqueItineraries(parsed, req);
  if (itineraries.length === 0) {
    throw new Error("DeepSeek returned 0 valid itineraries after validation.");
  }

  return {
    itineraries,
    providerUsed: "deepseek",
    groundingMode,
    generatedAt: searchResult.checkedAt,
    modelUsed: model,
    ...(hasGroundedPricing
      ? {}
      : {
          notice:
            "DeepSeek generated estimates without live search results — check fares on the booking site.",
        }),
  };
}

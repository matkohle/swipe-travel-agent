import { GoogleGenAI } from "@google/genai";
import { resolveTripDates, sanitizeExternalUrl } from "@/lib/booking/links";
import {
  buildItineraryPrompt,
  filterValidUniqueItineraries,
  parseRawModelItineraries,
} from "@/lib/ai/prompts";
import type {
  GenerateItinerariesRequest,
  GenerateItinerariesResponse,
} from "@/types/travel";

const GEMINI_TIMEOUT_MS = 40_000;

/**
 * Generates grounded travel itineraries using Google Gemini with native Google Search grounding.
 */
export async function generateWithGemini(
  req: GenerateItinerariesRequest
): Promise<GenerateItinerariesResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const ai = new GoogleGenAI({ apiKey });

  const resolvedDates = resolveTripDates(req.brief);
  const { systemInstruction, userPrompt } = buildItineraryPrompt(
    req,
    resolvedDates
  );

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      temperature: 0.7,
      tools: [{ googleSearch: {} }],
      abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    },
  });

  const rawText = response.text?.trim() ?? "";
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
  const chunks = groundingMetadata?.groundingChunks ?? [];
  const seenUrls = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];

  for (const chunk of chunks) {
    const cleanUrl = sanitizeExternalUrl(chunk.web?.uri);
    if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);
    sources.push({
      title: chunk.web?.title?.trim() || new URL(cleanUrl).hostname,
      url: cleanUrl,
    });
  }

  const hasGroundedPricing =
    sources.length > 0 || (groundingMetadata?.webSearchQueries?.length ?? 0) > 0;
  const checkedAt = new Date().toISOString();

  const parsed = parseRawModelItineraries(rawText, req.brief, {
    providerUsed: "gemini",
    groundingMode: "live-google-search",
    sources,
    checkedAt,
    hasGroundedPricing,
  });

  const itineraries = filterValidUniqueItineraries(parsed, req);
  if (itineraries.length === 0) {
    throw new Error("Gemini returned 0 valid itineraries after validation.");
  }

  return {
    itineraries,
    providerUsed: "gemini",
    groundingMode: "live-google-search",
    generatedAt: checkedAt,
  };
}

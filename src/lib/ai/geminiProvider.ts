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
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-2.5-flash",
] as const;

export interface GeminiProviderOptions {
  apiKeyOverride?: string;
  modelOverride?: string;
  candidateCount?: number;
}

export type GeminiGenerateResult = GenerateItinerariesResponse & {
  modelUsed: string;
};

/**
 * Builds the deduplicated Gemini model cascade starting from explicit overrides and env defaults.
 */
export function buildGeminiModelCascade(modelOverride?: string): string[] {
  const rawModels = [
    modelOverride,
    process.env.GEMINI_MODEL,
    ...FALLBACK_GEMINI_MODELS,
  ];

  const seen = new Set<string>();
  const cascade: string[] = [];

  for (const raw of rawModels) {
    const clean = raw?.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    cascade.push(clean);
  }

  return cascade;
}

/**
 * Checks whether an error from the Gemini SDK indicates a missing or unsupported model ID (404 / NOT_FOUND).
 */
export function isModelNotFoundError(error: unknown): boolean {
  if (!error) return false;

  const status = (error as { status?: unknown })?.status;
  if (status === 404) return true;

  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();

  return (
    message.includes("404") ||
    message.includes("not_found") ||
    message.includes("is not found") ||
    message.includes("model not found") ||
    message.includes("not supported for generatecontent")
  );
}

/**
 * Generates grounded travel itineraries using Google Gemini with automatic 404 model cascade
 * and native Google Search grounding.
 */
export async function generateWithGemini(
  req: GenerateItinerariesRequest,
  options: GeminiProviderOptions = {}
): Promise<GeminiGenerateResult> {
  const apiKey =
    options.apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const models = buildGeminiModelCascade(options.modelOverride);
  const ai = new GoogleGenAI({ apiKey });

  const resolvedDates = resolveTripDates(req.brief);
  const { systemInstruction, userPrompt } = buildItineraryPrompt(
    req,
    resolvedDates,
    undefined,
    { requestedCount: options.candidateCount }
  );

  let responseText = "";
  let groundingMetadata:
    | {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        webSearchQueries?: string[];
      }
    | undefined;
  let modelUsed = models[0] ?? DEFAULT_GEMINI_MODEL;
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    const candidateModel = models[i];
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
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
        throw new Error(`Gemini (${candidateModel}) returned an empty response.`);
      }

      responseText = rawText;
      groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      modelUsed = candidateModel;
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
      const hasNext = i + 1 < models.length;
      if (hasNext && isModelNotFoundError(error)) {
        console.warn(
          `[Drift AI] Gemini model "${candidateModel}" returned 404/NOT_FOUND, falling back to "${models[i + 1]}".`
        );
        continue;
      }
      throw error;
    }
  }

  if (!responseText) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Gemini failed to generate a response across all models.");
  }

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

  const parsed = parseRawModelItineraries(responseText, req.brief, {
    providerUsed: "gemini",
    groundingMode: "live-google-search",
    sources,
    checkedAt,
    hasGroundedPricing,
  });

  const itineraries = filterValidUniqueItineraries(parsed, req);
  if (itineraries.length === 0) {
    throw new Error(
      `Gemini (${modelUsed}) returned 0 valid itineraries after validation.`
    );
  }

  return {
    itineraries,
    providerUsed: "gemini",
    groundingMode: "live-google-search",
    generatedAt: checkedAt,
    modelUsed,
  };
}

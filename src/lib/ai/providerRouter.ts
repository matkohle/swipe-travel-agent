import { generateWithDeepSeek } from "@/lib/ai/deepseekProvider";
import { generateWithGemini } from "@/lib/ai/geminiProvider";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import {
  AIProviderChoiceSchema,
  type AIProviderChoice,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type ProviderStatus,
} from "@/types/travel";

type LiveProvider = "gemini" | "deepseek";

function readEnvProvider(): AIProviderChoice {
  const raw = process.env.AI_PROVIDER?.trim().toLowerCase();
  const parsed = AIProviderChoiceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "auto";
}

function getProviderOrder(
  status: ProviderStatus,
  preferredProvider?: AIProviderChoice
): LiveProvider[] {
  if (status.configured.length === 0) {
    return [];
  }

  let primary: LiveProvider | undefined;

  if (
    preferredProvider &&
    preferredProvider !== "auto" &&
    status.configured.includes(preferredProvider)
  ) {
    primary = preferredProvider;
  } else if (status.defaultProvider !== "demo") {
    primary = status.defaultProvider;
  } else {
    primary = status.configured[0];
  }

  const secondary = status.configured.find((provider) => provider !== primary);
  return secondary ? [primary, secondary] : [primary];
}

async function runProvider(
  provider: LiveProvider,
  req: GenerateItinerariesRequest
): Promise<GenerateItinerariesResponse> {
  if (provider === "gemini") {
    return generateWithGemini(req);
  }
  return generateWithDeepSeek(req);
}

/**
 * Reports configured live AI/search providers and active default routing preference.
 */
export function getProviderStatus(): ProviderStatus {
  const envProvider = readEnvProvider();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasDeepSeek = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
  const hasTavily = Boolean(process.env.TAVILY_API_KEY?.trim());

  const configured: LiveProvider[] = [];
  if (hasGemini) configured.push("gemini");
  if (hasDeepSeek) configured.push("deepseek");

  let defaultProvider: ProviderStatus["defaultProvider"] = "demo";
  if (configured.length > 0) {
    if (envProvider === "gemini" && hasGemini) {
      defaultProvider = "gemini";
    } else if (envProvider === "deepseek" && hasDeepSeek) {
      defaultProvider = "deepseek";
    } else {
      defaultProvider = hasGemini ? "gemini" : "deepseek";
    }
  }

  return {
    configured,
    defaultProvider,
    envProvider,
    hasTavily,
    liveModeAvailable: configured.length > 0,
  };
}

/**
 * Routes itinerary generation through configured live AI providers with graceful fallback
 * to secondary provider and offline curated itineraries so discovery never dead-ends.
 */
export async function generateItineraries(
  req: GenerateItinerariesRequest
): Promise<GenerateItinerariesResponse> {
  const status = getProviderStatus();
  const providerOrder = getProviderOrder(status, req.preferredProvider);

  if (providerOrder.length === 0) {
    return generateOfflineBatch(
      req,
      "Preview mode: add GEMINI_API_KEY or DEEPSEEK_API_KEY on the server for live search."
    );
  }

  for (let i = 0; i < providerOrder.length; i++) {
    const provider = providerOrder[i];
    try {
      const response = await runProvider(provider, req);
      if (i > 0) {
        return {
          ...response,
          notice:
            response.notice ??
            `Primary provider was unavailable; generated live results via ${provider}.`,
        };
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[Drift AI] Provider "${provider}" failed (${message}).${
          i + 1 < providerOrder.length ? " Trying fallback provider." : ""
        }`
      );
    }
  }

  return generateOfflineBatch(
    req,
    "Live search was temporarily unavailable, showing offline-ready itineraries with live partner booking links."
  );
}

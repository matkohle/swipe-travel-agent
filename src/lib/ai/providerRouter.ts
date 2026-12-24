import { generateWithDeepSeek } from "@/lib/ai/deepseekProvider";
import {
  DEFAULT_GEMINI_MODEL,
  generateWithGemini,
} from "@/lib/ai/geminiProvider";
import { hasModelKey } from "@/lib/ai/askModel";
import {
  exploreDestinations,
  type DestinationIdea,
} from "@/lib/ai/exploreDestinations";
import { destinationByName } from "@/data/destinations";
import { buildPlaceCards, generateOfflineBatch } from "@/lib/demo/offlineData";
import {
  describeBudgetGap,
  fitsBudget,
  getTripCost,
} from "@/lib/pricing/budget";
import { SearchSession } from "@/lib/search/providers/session";
import {
  enrichItineraryWithLiveTravelData,
  resolveEffectiveTravelKeys,
} from "@/lib/search/travelEngines";
import {
  AIProviderChoiceSchema,
  type AIProviderChoice,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type GroundingMode,
  type ItineraryCard,
  type ItineraryDiagnostics,
  type LiveTravelEngine,
  type ProviderStatus,
  type UserApiKeys,
} from "@/types/travel";

type LiveProvider = "gemini" | "deepseek";

function readEnvProvider(): AIProviderChoice {
  const raw = process.env.AI_PROVIDER?.trim().toLowerCase();
  const parsed = AIProviderChoiceSchema.safeParse(raw);
  return parsed.success ? parsed.data : "auto";
}

function unwrapJsonErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return raw;

  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: string; code?: number; status?: string };
      message?: string;
    };
    const msg = parsed?.error?.message?.trim() || parsed?.message?.trim();
    if (msg && msg !== "{}") {
      return parsed?.error?.code ? `${parsed.error.code}: ${msg}` : msg;
    }
    if (parsed?.error?.code) {
      return `HTTP ${parsed.error.code}${
        parsed.error.status ? ` (${parsed.error.status})` : ""
      }`;
    }
  } catch {
    return raw;
  }

  return raw;
}

/**
 * Redacts credentials/tokens and unwraps JSON provider error payloads into a concise message.
 */
export function sanitizeProviderError(
  error: unknown,
  extraSecret?: string
): string {
  const raw = error instanceof Error ? error.message : String(error);
  const unwrapped = unwrapJsonErrorMessage(raw);
  const withoutExtra = extraSecret
    ? unwrapped.replaceAll(extraSecret, "[REDACTED]")
    : unwrapped;
  const redacted = withoutExtra
    .replaceAll(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replaceAll(/sk-[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replaceAll(/apify_api_[0-9A-Za-z_-]{8,}/g, "[REDACTED_TOKEN]")
    .replaceAll(/([?&](?:api_key|key|token)=)[^&\s]+/gi, "$1[REDACTED]")
    .replaceAll(/\s+/g, " ")
    .trim();

  return redacted.length > 180 ? `${redacted.slice(0, 177)}...` : redacted;
}

function getProviderOrder(
  status: ProviderStatus,
  reqProvider: AIProviderChoice | undefined,
  byokKeys: UserApiKeys
): LiveProvider[] {
  if (status.configured.length === 0) {
    return [];
  }

  const hasByokGemini = Boolean(byokKeys.geminiApiKey?.trim());
  const hasByokDeepSeek = Boolean(byokKeys.deepseekApiKey?.trim());

  let primary: LiveProvider | undefined;

  if (
    reqProvider &&
    reqProvider !== "auto" &&
    status.configured.includes(reqProvider)
  ) {
    primary = reqProvider;
  } else if (hasByokGemini && status.configured.includes("gemini")) {
    primary = "gemini";
  } else if (hasByokDeepSeek && status.configured.includes("deepseek")) {
    primary = "deepseek";
  } else if (status.defaultProvider !== "demo") {
    primary = status.defaultProvider;
  } else {
    primary = status.configured[0];
  }

  const secondary = status.configured.find((provider) => provider !== primary);
  return secondary ? [primary, secondary] : [primary];
}

function selectCardsPreservingWildcard(
  cards: ItineraryCard[],
  targetCount: number
): ItineraryCard[] {
  if (cards.length <= targetCount) return [...cards];

  if (targetCount <= 1) {
    const regular = cards.find((c) => !c.isWildcard);
    return [regular ?? cards[0]];
  }

  const regularCards = cards.filter((c) => !c.isWildcard);
  const wildcardCards = cards.filter((c) => c.isWildcard);

  const selected: ItineraryCard[] = [];
  const wildcardPick = wildcardCards[0];
  const maxRegular = wildcardPick ? targetCount - 1 : targetCount;

  for (const card of regularCards) {
    if (selected.length >= maxRegular) break;
    selected.push(card);
  }

  if (wildcardPick && selected.length < targetCount) {
    selected.push(wildcardPick);
  }

  // Fill any remaining slots from leftover regular or wildcard cards
  if (selected.length < targetCount) {
    for (const card of cards) {
      if (selected.length >= targetCount) break;
      if (!selected.some((s) => s.id === card.id)) {
        selected.push(card);
      }
    }
  }

  return selected;
}

/**
 * Trips that fit the budget first, then the cheapest others with the honest gap.
 * Never changes a card, so a trip costs the same whatever the budget is.
 */
export function rankByBudget(
  cards: ItineraryCard[],
  req: GenerateItinerariesRequest
): {
  cards: ItineraryCard[];
  fittingCount: number;
  budgetWarning?: string;
} {
  const { totalBudget, currency } = req.brief;
  const fitting = cards.filter((card) =>
    fitsBudget(getTripCost(card), totalBudget)
  );
  const cheapestOver = cards
    .filter((card) => !fitting.includes(card))
    .sort((a, b) => getTripCost(a).cheapestTotal - getTripCost(b).cheapestTotal);

  const selected = selectCardsPreservingWildcard(fitting, req.count);
  selected.push(...cheapestOver.slice(0, req.count - selected.length));
  const budgetWarning = describeBudgetGap(
    selected.map(getTripCost),
    totalBudget,
    currency
  );
  return {
    cards: selected,
    fittingCount: fitting.length,
    ...(budgetWarning ? { budgetWarning } : {}),
  };
}

function resolveCombinedGroundingMode(
  baseMode: GroundingMode,
  enginesUsed: LiveTravelEngine[]
): GroundingMode {
  if (enginesUsed.length === 0) return baseMode;

  const primary = enginesUsed[0];
  switch (primary) {
    case "kiwi":
      return "live-kiwi";
    case "trivago":
      return "live-trivago";
    case "serpapi":
      return "live-serpapi";
    case "searchapi":
      return "live-searchapi";
    case "apify":
      return "live-apify";
  }
}

/**
 * Reports configured live AI/search providers, travel engines, and Google OAuth readiness.
 */
export function getProviderStatus(byokKeys: UserApiKeys = {}): ProviderStatus {
  const envProvider = readEnvProvider();
  const hasGemini = Boolean(
    byokKeys.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim()
  );
  const hasDeepSeek = Boolean(
    byokKeys.deepseekApiKey?.trim() || process.env.DEEPSEEK_API_KEY?.trim()
  );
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

  const googleClientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const googleOAuthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  const liveTravelEngines = resolveEffectiveTravelKeys(byokKeys).configuredEngines;
  const defaultGeminiModel =
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  return {
    configured,
    defaultProvider,
    envProvider,
    hasTavily,
    liveModeAvailable: configured.length > 0,
    liveTravelEngines,
    googleOAuthConfigured,
    ...(googleClientId ? { googleClientId } : {}),
    defaultGeminiModel,
  };
}

/**
 * Routes itinerary generation through configured live AI providers (respecting BYOK keys),
 * enriches candidates in parallel with Wikipedia city imagery and live SerpApi/SearchApi/Apify
 * flight & stay pricing, and ranks them by how well they fit the budget.
 */
export async function generateItineraries(
  req: GenerateItinerariesRequest,
  byokKeys: UserApiKeys = {}
): Promise<GenerateItinerariesResponse> {
  const status = getProviderStatus(byokKeys);
  const providerOrder = getProviderOrder(status, req.preferredProvider, byokKeys);
  const candidateCount = Math.min(6, req.count + 2);

  let baseResponse:
    | (GenerateItinerariesResponse & { modelUsed?: string })
    | null = null;
  const failureDetails: Array<{
    provider: LiveProvider;
    usedByok: boolean;
    message: string;
  }> = [];

  // The AI says where to look and real fares sort the ideas. Places with a prepared
  // plan are shown at once, so the AI only writes plans for the others.
  let ideas: DestinationIdea[] = [];
  if (hasModelKey(byokKeys)) {
    try {
      ideas = await exploreDestinations(req, byokKeys, candidateCount);
    } catch (error) {
      console.warn(`[Drift AI] No ideas (${sanitizeProviderError(error)}).`);
    }
  }
  const prepared = buildPlaceCards(
    ideas.flatMap(({ city }) => destinationByName(city)?.iata ?? []),
    req.brief
  );
  const unplanned = ideas.filter(({ city }) => !destinationByName(city));
  const needsPlans = ideas.length === 0 || unplanned.length > 0;

  for (let i = 0; needsPlans && i < providerOrder.length; i++) {
    const provider = providerOrder[i];
    const usedByok =
      provider === "gemini"
        ? Boolean(byokKeys.geminiApiKey?.trim())
        : Boolean(byokKeys.deepseekApiKey?.trim());

    try {
      if (provider === "gemini") {
        baseResponse = await generateWithGemini(req, {
          apiKeyOverride: byokKeys.geminiApiKey,
          modelOverride: byokKeys.geminiModel,
          candidateCount,
          ...(unplanned.length > 0 ? { only: unplanned } : {}),
        });
      } else {
        baseResponse = await generateWithDeepSeek(req, {
          apiKeyOverride: byokKeys.deepseekApiKey,
          candidateCount,
          ...(unplanned.length > 0 ? { only: unplanned } : {}),
        });
      }
      break;
    } catch (error) {
      const sanitized = sanitizeProviderError(error);
      failureDetails.push({ provider, usedByok, message: sanitized });
      console.warn(
        `[Drift AI] Provider "${provider}" failed (${sanitized}).${
          i + 1 < providerOrder.length ? " Trying fallback provider." : ""
        }`
      );
    }
  }

  if (prepared.length > 0) {
    const planned = [...prepared, ...(baseResponse?.itineraries ?? [])];
    const order = ideas.map(({ iata }) => iata);
    const rankOf = (card: ItineraryCard) => {
      const rank = order.indexOf(card.destinationIata);
      return rank < 0 ? order.length : rank;
    };
    baseResponse = {
      providerUsed: providerOrder[0],
      groundingMode: "offline-demo",
      generatedAt: new Date().toISOString(),
      ...baseResponse,
      itineraries: planned
        .map((card) => ({ ...card, providerUsed: providerOrder[0] }))
        .sort((a, b) => rankOf(a) - rankOf(b)),
    };
  }

  let fallbackNotice: string | undefined;
  let aiProviderLabel = "offline-demo";

  if (!baseResponse) {
    const message =
      providerOrder.length === 0
        ? "These trips come from Drift's own list. Add a Gemini or DeepSeek key in Profile → Keys to search everywhere."
        : "The AI search failed, so these trips come from Drift's own list.";
    baseResponse = generateOfflineBatch(req, message);
    fallbackNotice = message;
  } else {
    aiProviderLabel = baseResponse.modelUsed
      ? `${baseResponse.providerUsed} (${baseResponse.modelUsed})`
      : baseResponse.providerUsed;
  }

  // Price only the cards we intend to show; price the spares only if some do not fit the budget.
  const session = new SearchSession();
  const enrich = (cards: ItineraryCard[]) =>
    Promise.all(
      cards.map((card) =>
        enrichItineraryWithLiveTravelData(card, req.brief, byokKeys, session)
      )
    );
  const firstPicks = selectCardsPreservingWildcard(
    baseResponse.itineraries,
    req.count
  );
  const spares = baseResponse.itineraries.filter(
    (card) => !firstPicks.includes(card)
  );
  const enrichedResults = await enrich(firstPicks);
  let gated = rankByBudget(
    enrichedResults.map((res) => res.card),
    req
  );
  if (spares.length > 0 && gated.fittingCount < req.count) {
    enrichedResults.push(...(await enrich(spares)));
    gated = rankByBudget(
      enrichedResults.map((res) => res.card),
      req
    );
  }
  const finalCardIds = new Set(gated.cards.map((card) => card.id));
  const finalEnrichmentStats = enrichedResults.filter((res) =>
    finalCardIds.has(res.card.id)
  );

  const enginesUsed = Array.from(
    new Set(
      finalEnrichmentStats
        .map((r) => r.engineUsed)
        .filter((e): e is LiveTravelEngine => e !== "none")
    )
  );
  const livePriceCount = finalEnrichmentStats.filter(
    (r) => r.hasLiveFlight || r.hasLiveStay
  ).length;
  const directListingCount = finalEnrichmentStats.filter(
    (r) => r.hasDirectListing
  ).length;

  const succeededWithFallback =
    failureDetails.length > 0 && baseResponse.providerUsed !== "demo";

  const byokErrors = !succeededWithFallback
    ? failureDetails
        .filter((f) => f.usedByok)
        .map((f) => `Your ${f.provider} key returned an error: ${f.message}`)
    : [];

  const nonByokFallback = succeededWithFallback
    ? `${failureDetails[0].provider} was unavailable (${failureDetails[0].message}); generated live results via ${baseResponse.providerUsed}.`
    : undefined;

  const warningParts = [
    ...byokErrors,
    ...(byokErrors.length === 0 && failureDetails.length > 0 && baseResponse.providerUsed === "demo"
      ? [`${failureDetails[0].provider}: ${failureDetails[0].message}`]
      : []),
    ...(nonByokFallback ? [nonByokFallback] : []),
    ...session.issues,
    ...(gated.budgetWarning ? [gated.budgetWarning] : []),
  ];

  const warningDetail =
    warningParts.length > 0 ? warningParts.join(" · ") : undefined;

  const noticeParts = [
    ...byokErrors,
    ...(nonByokFallback ? [nonByokFallback] : []),
    ...(gated.budgetWarning ? [gated.budgetWarning] : []),
    ...(baseResponse.notice &&
    !byokErrors.length &&
    !nonByokFallback &&
    !fallbackNotice
      ? [baseResponse.notice]
      : []),
    ...(fallbackNotice && !byokErrors.length ? [fallbackNotice] : []),
  ];
  const combinedNotice =
    noticeParts.length > 0
      ? Array.from(new Set(noticeParts)).join(" ")
      : undefined;

  const diagnostics: ItineraryDiagnostics = {
    aiProvider: aiProviderLabel,
    travelDataEngine: enginesUsed.length > 0 ? enginesUsed.join(" + ") : "none",
    livePriceCount,
    directListingCount,
    searchesUsed: session.callsUsed,
    ...(warningDetail ? { warningDetail } : {}),
  };

  const finalGroundingMode =
    baseResponse.providerUsed === "demo" && livePriceCount === 0
      ? "offline-demo"
      : resolveCombinedGroundingMode(baseResponse.groundingMode, enginesUsed);

  return {
    itineraries: gated.cards,
    providerUsed: baseResponse.providerUsed,
    groundingMode: finalGroundingMode,
    generatedAt: baseResponse.generatedAt,
    ...(combinedNotice ? { notice: combinedNotice } : {}),
    diagnostics,
  };
}

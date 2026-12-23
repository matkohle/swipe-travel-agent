import { generateWithDeepSeek } from "@/lib/ai/deepseekProvider";
import {
  DEFAULT_GEMINI_MODEL,
  generateWithGemini,
} from "@/lib/ai/geminiProvider";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { SearchSession } from "@/lib/search/providers/session";
import {
  enrichItineraryWithLiveTravelData,
  resolveEffectiveTravelKeys,
} from "@/lib/search/travelEngines";
import {
  AIProviderChoiceSchema,
  formatMoney,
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

function trimActivitiesToFitBudget(
  card: ItineraryCard,
  totalBudget: number
): ItineraryCard {
  const baseTotal = card.flight.price.amount + card.stay.price.amount;
  const activitiesTotal = card.activities.reduce(
    (sum, act) => sum + act.price.amount,
    0
  );
  const currentTotal = Math.round(baseTotal + activitiesTotal);

  if (currentTotal <= totalBudget || card.activities.length === 0) {
    return {
      ...card,
      estimatedTotal: currentTotal,
      budgetDelta: Math.round(totalBudget - currentTotal),
    };
  }

  if (baseTotal > totalBudget) {
    return {
      ...card,
      estimatedTotal: currentTotal,
      budgetDelta: Math.round(totalBudget - currentTotal),
    };
  }

  const activityHeadroom = Math.max(0, totalBudget - baseTotal);
  // Keep highest-value / lowest-cost activities that fit cleanly inside headroom
  const sortedByCost = [...card.activities].sort(
    (a, b) => a.price.amount - b.price.amount || a.day - b.day
  );

  const keptIds = new Set<string>();
  let runningActivityCost = 0;

  for (const act of sortedByCost) {
    if (runningActivityCost + act.price.amount <= activityHeadroom) {
      keptIds.add(act.id);
      runningActivityCost += act.price.amount;
    }
  }

  const keptActivities = card.activities.filter((act) => keptIds.has(act.id));
  const updatedDayByDay = card.dayByDay.map((dayPlan) => ({
    ...dayPlan,
    activityIds: dayPlan.activityIds.filter((id) => keptIds.has(id)),
  }));

  const newTotal = Math.round(baseTotal + runningActivityCost);
  return {
    ...card,
    activities: keptActivities,
    dayByDay: updatedDayByDay,
    estimatedTotal: newTotal,
    budgetDelta: Math.round(totalBudget - newTotal),
  };
}

function selectCardsPreservingWildcard(
  cards: ItineraryCard[],
  targetCount: number
): ItineraryCard[] {
  if (cards.length <= targetCount) return cards;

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

function applyStrictBudgetGate(
  cards: ItineraryCard[],
  req: GenerateItinerariesRequest
): {
  cards: ItineraryCard[];
  budgetWarning?: string;
} {
  const { totalBudget, currency } = req.brief;
  const stayAligned = cards.map((card) => {
    if (!card.stayOptions || card.stayOptions.length === 0) return card;
    const affordableStays = card.stayOptions.filter(
      (opt) => card.flight.price.amount + opt.price.amount <= totalBudget
    );
    const chosenStay =
      card.flight.price.amount + card.stay.price.amount <= totalBudget
        ? card.stay
        : affordableStays[0] ?? card.stay;
    const nextStayOptions =
      affordableStays.length > 0 ? affordableStays : card.stayOptions;
    const actsTotal = card.activities.reduce((s, a) => s + a.price.amount, 0);
    const nextTotal = Math.round(
      card.flight.price.amount + chosenStay.price.amount + actsTotal
    );
    return {
      ...card,
      stay: chosenStay,
      stayOptions: nextStayOptions,
      estimatedTotal: nextTotal,
      budgetDelta: Math.round(totalBudget - nextTotal),
    };
  });

  const adjusted = stayAligned.map((card) =>
    trimActivitiesToFitBudget(card, totalBudget)
  );

  const withinBudget = adjusted.filter(
    (card) => card.estimatedTotal <= totalBudget
  );

  if (withinBudget.length > 0) {
    const selected = selectCardsPreservingWildcard(withinBudget, req.count);
    return { cards: selected };
  }

  const sortedClosest = [...adjusted].sort(
    (a, b) => a.estimatedTotal - b.estimatedTotal
  );
  const closestSelected = selectCardsPreservingWildcard(
    sortedClosest,
    req.count
  );

  return {
    cards: closestSelected,
    budgetWarning: `Live market flight and stay rates currently exceed your ${formatMoney(
      totalBudget,
      currency
    )} budget ceiling — showing the closest available options.`,
  };
}

function resolveCombinedGroundingMode(
  baseMode: GroundingMode,
  enginesUsed: LiveTravelEngine[]
): GroundingMode {
  if (enginesUsed.length === 0) return baseMode;

  const primary = enginesUsed[0];
  switch (primary) {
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
 * flight & stay pricing, and enforces strict S0 budget compliance.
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

  for (let i = 0; i < providerOrder.length; i++) {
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
        });
      } else {
        baseResponse = await generateWithDeepSeek(req, {
          apiKeyOverride: byokKeys.deepseekApiKey,
          candidateCount,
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

  let fallbackNotice: string | undefined;
  let aiProviderLabel = "offline-demo";

  if (!baseResponse) {
    const message =
      providerOrder.length === 0
        ? "Preview mode: add your Gemini or DeepSeek API key in Settings (or configure server env keys) for live AI itinerary discovery."
        : "Live AI search failed; showing offline-ready itineraries with live partner booking links.";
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
  let gated = applyStrictBudgetGate(
    enrichedResults.map((res) => res.card),
    req
  );
  if (
    spares.length > 0 &&
    (gated.budgetWarning || gated.cards.length < req.count)
  ) {
    enrichedResults.push(...(await enrich(spares)));
    gated = applyStrictBudgetGate(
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

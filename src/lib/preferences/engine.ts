import {
  ACCOMMODATION_LABELS,
  CLIMATE_LABELS,
  DISLIKE_REASON_LABELS,
  PACE_LABELS,
  TRAVEL_STYLE_LABELS,
  DislikeReasonSchema,
  type AccommodationType,
  type Climate,
  type DislikeReason,
  type ItineraryCard,
  type LearnedTasteProfile,
  type Pace,
  type SwipeSignal,
  type TravelStyle,
} from "@/types/travel";
import {
  createInitialTasteProfile,
  getScopedStorageKey,
  removeStoredKey,
} from "@/lib/preferences/storage";

const MIN_SCORE = -10;
const MAX_SCORE = 10;
const MAX_RECENT_SIGNALS = 20;

export interface TasteBarItem {
  key: string;
  label: string;
  score: number;
  strengthPercent: number;
}

export interface TasteInsights {
  learningStage: "Warming up" | "Learning your taste" | "Tuned to you";
  stageDescription: string;
  topStyles: TasteBarItem[];
  avoidedStyles: TasteBarItem[];
  topClimates: TasteBarItem[];
  topPaces: TasteBarItem[];
  topAccommodations: TasteBarItem[];
  dislikeBreakdown: Array<{
    reason: DislikeReason;
    label: string;
    count: number;
  }>;
  budgetSplit: {
    flightPercent: number;
    stayPercent: number;
    activitiesPercent: number;
  };
}

function clampScore(value: number): number {
  const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, value));
  return Math.round(clamped * 100) / 100;
}

function roundWeight(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
}

function normalizeBudgetSplit(
  flight: number,
  stay: number,
  activities: number
): LearnedTasteProfile["budgetSplitPreference"] {
  const safeF = Math.max(0, flight);
  const safeS = Math.max(0, stay);
  const safeA = Math.max(0, activities);
  const total = safeF + safeS + safeA;
  if (total <= 0) {
    return { flightWeight: 0.34, stayWeight: 0.48, activitiesWeight: 0.18 };
  }
  const flightWeight = roundWeight(safeF / total);
  const stayWeight = roundWeight(safeS / total);
  const activitiesWeight = roundWeight(Math.max(0, 1 - flightWeight - stayWeight));
  return { flightWeight, stayWeight, activitiesWeight };
}

function shiftBudgetForPriceSensitivity(
  split: LearnedTasteProfile["budgetSplitPreference"]
): LearnedTasteProfile["budgetSplitPreference"] {
  const rawFlight = Math.max(0.05, split.flightWeight - 0.02);
  const rawStay = Math.max(0.05, split.stayWeight - 0.03);
  const rawActivities = Math.max(0.05, 1 - rawFlight - rawStay);
  return normalizeBudgetSplit(rawFlight, rawStay, rawActivities);
}

function updateBudgetEmaFromCard(
  split: LearnedTasteProfile["budgetSplitPreference"],
  card: ItineraryCard
): LearnedTasteProfile["budgetSplitPreference"] {
  const flightAmt = Math.max(0, card.flight.price.amount);
  const stayAmt = Math.max(0, card.stay.price.amount);
  const activitiesAmt = card.activities.reduce(
    (sum, item) => sum + Math.max(0, item.price.amount),
    0
  );
  const componentSum = flightAmt + stayAmt + activitiesAmt;
  if (componentSum <= 0) {
    return split;
  }

  const actualFlight = flightAmt / componentSum;
  const actualStay = stayAmt / componentSum;
  const actualActivities = activitiesAmt / componentSum;

  return normalizeBudgetSplit(
    0.7 * split.flightWeight + 0.3 * actualFlight,
    0.7 * split.stayWeight + 0.3 * actualStay,
    0.7 * split.activitiesWeight + 0.3 * actualActivities
  );
}

function formatDestinationExclusion(card: ItineraryCard): string {
  return `${card.destinationCity} (${card.destinationIata})`;
}

function addUniqueString(list: string[], value: string): string[] {
  const normalized = value.trim().toLowerCase();
  if (list.some((item) => item.trim().toLowerCase() === normalized)) {
    return list;
  }
  return [...list, value];
}

function adjustRecordValue<K extends string>(
  record: Record<K, number>,
  key: K,
  delta: number
): Record<K, number> {
  return {
    ...record,
    [key]: clampScore((record[key] ?? 0) + delta),
  };
}

function adjustStyleScores(
  scores: Record<TravelStyle, number>,
  styles: TravelStyle[],
  delta: number
): Record<TravelStyle, number> {
  const next = { ...scores };
  const seen = new Set<TravelStyle>();
  for (const style of styles) {
    if (seen.has(style)) continue;
    seen.add(style);
    next[style] = clampScore((next[style] ?? 0) + delta);
  }
  return next;
}

/**
 * Records a user swipe ("save" or "pass") against an itinerary card and returns
 * an updated immutable LearnedTasteProfile.
 */
export function recordSwipe(
  profile: LearnedTasteProfile,
  card: ItineraryCard,
  action: "save" | "pass",
  reason?: DislikeReason
): LearnedTasteProfile {
  const destinationLabel = formatDestinationExclusion(card);
  const excludedDestinations = addUniqueString(
    profile.excludedDestinations,
    destinationLabel
  );

  let styleScores = { ...profile.styleScores };
  let climateScores = { ...profile.climateScores };
  let paceScores = { ...profile.paceScores };
  let accommodationScores = { ...profile.accommodationScores };
  let budgetSplitPreference = { ...profile.budgetSplitPreference };
  const dislikeReasonCounts = { ...profile.dislikeReasonCounts };
  let savedDestinationIds = [...profile.savedDestinationIds];

  if (action === "save") {
    styleScores = adjustStyleScores(styleScores, card.styles, 2.2);
    climateScores = adjustRecordValue(climateScores, card.climate, 1.6);
    paceScores = adjustRecordValue(paceScores, card.pace, 1.4);
    accommodationScores = adjustRecordValue(
      accommodationScores,
      card.stay.type,
      1.6
    );
    budgetSplitPreference = updateBudgetEmaFromCard(
      budgetSplitPreference,
      card
    );
    savedDestinationIds = addUniqueString(savedDestinationIds, card.id);
  } else {
    const styleDelta = reason === "not-my-vibe" ? -2.0 : -1.2;
    const climateDelta = reason === "too-far" ? -1.4 : -0.9;
    styleScores = adjustStyleScores(styleScores, card.styles, styleDelta);
    climateScores = adjustRecordValue(
      climateScores,
      card.climate,
      climateDelta
    );
    paceScores = adjustRecordValue(paceScores, card.pace, -0.7);
    accommodationScores = adjustRecordValue(
      accommodationScores,
      card.stay.type,
      -0.7
    );

    if (reason === "too-pricey") {
      budgetSplitPreference = shiftBudgetForPriceSensitivity(
        budgetSplitPreference
      );
    }
    if (reason) {
      dislikeReasonCounts[reason] = (dislikeReasonCounts[reason] ?? 0) + 1;
    }
  }

  const signal: SwipeSignal = {
    destination: destinationLabel,
    action,
    ...(reason ? { reason } : {}),
    timestamp: new Date().toISOString(),
  };

  return {
    ...profile,
    totalSwipes: profile.totalSwipes + 1,
    rightSwipes: action === "save" ? profile.rightSwipes + 1 : profile.rightSwipes,
    leftSwipes: action === "pass" ? profile.leftSwipes + 1 : profile.leftSwipes,
    styleScores,
    climateScores,
    paceScores,
    accommodationScores,
    budgetSplitPreference,
    dislikeReasonCounts,
    excludedDestinations,
    savedDestinationIds,
    recentSignals: [signal, ...profile.recentSignals].slice(
      0,
      MAX_RECENT_SIGNALS
    ),
  };
}

/**
 * Retroactively attaches quick-reason pill feedback immediately after a left
 * swipe without double-counting totalSwipes or leftSwipes.
 */
export function applyDislikeReason(
  profile: LearnedTasteProfile,
  card: ItineraryCard,
  reason: DislikeReason
): LearnedTasteProfile {
  const destinationLabel = formatDestinationExclusion(card);
  const normalizedTarget = destinationLabel.toLowerCase();

  const matchingIndex = profile.recentSignals.findIndex(
    (signal) =>
      signal.action === "pass" &&
      signal.destination.trim().toLowerCase() === normalizedTarget
  );

  const existingSignal =
    matchingIndex >= 0 ? profile.recentSignals[matchingIndex] : undefined;
  if (existingSignal?.reason === reason) {
    return profile;
  }

  let styleScores = { ...profile.styleScores };
  let climateScores = { ...profile.climateScores };
  let accommodationScores = { ...profile.accommodationScores };
  let budgetSplitPreference = { ...profile.budgetSplitPreference };
  const dislikeReasonCounts = { ...profile.dislikeReasonCounts };

  if (existingSignal?.reason) {
    dislikeReasonCounts[existingSignal.reason] = Math.max(
      0,
      (dislikeReasonCounts[existingSignal.reason] ?? 0) - 1
    );
  }
  dislikeReasonCounts[reason] = (dislikeReasonCounts[reason] ?? 0) + 1;

  if (reason === "not-my-vibe") {
    styleScores = adjustStyleScores(styleScores, card.styles, -0.8);
  } else if (reason === "too-far") {
    climateScores = adjustRecordValue(climateScores, card.climate, -0.8);
  } else if (reason === "too-pricey") {
    accommodationScores = adjustRecordValue(
      accommodationScores,
      card.stay.type,
      -0.8
    );
    budgetSplitPreference = shiftBudgetForPriceSensitivity(
      budgetSplitPreference
    );
  }

  let nextSignals: SwipeSignal[];
  if (matchingIndex >= 0) {
    nextSignals = profile.recentSignals.map((signal, index) =>
      index === matchingIndex ? { ...signal, reason } : signal
    );
  } else {
    const newSignal: SwipeSignal = {
      destination: destinationLabel,
      action: "pass",
      reason,
      timestamp: new Date().toISOString(),
    };
    nextSignals = [newSignal, ...profile.recentSignals].slice(
      0,
      MAX_RECENT_SIGNALS
    );
  }

  return {
    ...profile,
    styleScores,
    climateScores,
    paceScores: { ...profile.paceScores },
    accommodationScores,
    budgetSplitPreference,
    dislikeReasonCounts,
    recentSignals: nextSignals,
  };
}

function buildPositiveBars<K extends string>(
  scores: Record<K, number>,
  labels: Record<K, string>
): TasteBarItem[] {
  const positives = (Object.entries(scores) as Array<[K, number]>)
    .filter(([, score]) => score > 0)
    .sort(([, a], [, b]) => b - a);

  if (positives.length === 0) {
    return [];
  }

  const maxScore = positives[0][1];
  return positives.map(([key, score]) => ({
    key,
    label: labels[key] ?? key,
    score: Math.round(score * 100) / 100,
    strengthPercent:
      maxScore > 0
        ? Math.min(100, Math.max(0, Math.round((score / maxScore) * 100)))
        : 0,
  }));
}

function buildNegativeBars<K extends string>(
  scores: Record<K, number>,
  labels: Record<K, string>
): TasteBarItem[] {
  const negatives = (Object.entries(scores) as Array<[K, number]>)
    .filter(([, score]) => score < 0)
    .sort(([, a], [, b]) => a - b);

  if (negatives.length === 0) {
    return [];
  }

  const maxAbs = Math.abs(negatives[0][1]);
  return negatives.map(([key, score]) => ({
    key,
    label: labels[key] ?? key,
    score: Math.round(score * 100) / 100,
    strengthPercent:
      maxAbs > 0
        ? Math.min(
            100,
            Math.max(0, Math.round((Math.abs(score) / maxAbs) * 100))
          )
        : 0,
  }));
}

function weightsToPercentages(
  split: LearnedTasteProfile["budgetSplitPreference"]
): TasteInsights["budgetSplit"] {
  const total =
    split.flightWeight + split.stayWeight + split.activitiesWeight;
  const weights =
    total > 0
      ? [
          split.flightWeight / total,
          split.stayWeight / total,
          split.activitiesWeight / total,
        ]
      : [0.34, 0.48, 0.18];

  const raw = weights.map((w) => w * 100);
  const floored = raw.map((val) => Math.floor(val));
  let remainder = 100 - (floored[0] + floored[1] + floored[2]);

  const order = raw
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (const item of order) {
    if (remainder <= 0) break;
    floored[item.idx] += 1;
    remainder -= 1;
  }

  return {
    flightPercent: floored[0],
    stayPercent: floored[1],
    activitiesPercent: floored[2],
  };
}

/**
 * Computes human-readable insights, learning stage, normalized preference bars,
 * dislike breakdown, and budget allocation percentages from a LearnedTasteProfile.
 */
export function computeTasteInsights(
  profile: LearnedTasteProfile
): TasteInsights {
  let learningStage: TasteInsights["learningStage"];
  let stageDescription: string;

  if (profile.totalSwipes <= 2) {
    learningStage = "Warming up";
    stageDescription =
      "Swipe a few trips and Drift starts to learn what you like.";
  } else if (profile.totalSwipes <= 5) {
    learningStage = "Learning your taste";
    stageDescription =
      "Drift has a first idea of what you like.";
  } else {
    learningStage = "Tuned to you";
    stageDescription =
      "What you saved and passed on now decides which trips come first.";
  }

  const dislikeBreakdown = DislikeReasonSchema.options
    .map((reason) => ({
      reason,
      label: DISLIKE_REASON_LABELS[reason],
      count: profile.dislikeReasonCounts[reason] ?? 0,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    learningStage,
    stageDescription,
    topStyles: buildPositiveBars<TravelStyle>(
      profile.styleScores,
      TRAVEL_STYLE_LABELS
    ),
    avoidedStyles: buildNegativeBars<TravelStyle>(
      profile.styleScores,
      TRAVEL_STYLE_LABELS
    ),
    topClimates: buildPositiveBars<Climate>(
      profile.climateScores,
      CLIMATE_LABELS
    ),
    topPaces: buildPositiveBars<Pace>(profile.paceScores, PACE_LABELS),
    topAccommodations: buildPositiveBars<AccommodationType>(
      profile.accommodationScores,
      ACCOMMODATION_LABELS
    ),
    dislikeBreakdown,
    budgetSplit: weightsToPercentages(profile.budgetSplitPreference),
  };
}

/**
 * Clears any persisted taste profile in storage for the given user scope and returns a fresh zeroed profile.
 */
export function resetLearnedTaste(
  email?: string | null
): LearnedTasteProfile {
  removeStoredKey(getScopedStorageKey("taste", email));
  return createInitialTasteProfile();
}

/** Lets passed places come up again, except those the person has been to. Keeps the taste. */
export function forgetPasses(profile: LearnedTasteProfile): LearnedTasteProfile {
  const visited = new Set(
    profile.recentSignals
      .filter((signal) => signal.reason === "been-there")
      .map((signal) => signal.destination)
  );
  return {
    ...profile,
    excludedDestinations: profile.excludedDestinations.filter((destination) =>
      visited.has(destination)
    ),
  };
}

function addScores<K extends string>(
  a: Record<K, number>,
  b: Record<K, number>
): Record<K, number> {
  const sum = { ...a };
  for (const key of Object.keys(b) as K[]) {
    sum[key] = clampScore((sum[key] ?? 0) + b[key]);
  }
  return sum;
}

/** Joins two profiles of the same person, as if all swipes had been made in one place. */
export function mergeTasteProfiles(
  a: LearnedTasteProfile,
  b: LearnedTasteProfile
): LearnedTasteProfile {
  if (b.totalSwipes === 0) return a;
  if (a.totalSwipes === 0) return b;

  const weigh = (part: keyof LearnedTasteProfile["budgetSplitPreference"]) =>
    a.budgetSplitPreference[part] * a.totalSwipes +
    b.budgetSplitPreference[part] * b.totalSwipes;
  const dislikeReasonCounts = { ...a.dislikeReasonCounts };
  for (const reason of DislikeReasonSchema.options) {
    dislikeReasonCounts[reason] += b.dislikeReasonCounts[reason];
  }

  return {
    version: 1,
    totalSwipes: a.totalSwipes + b.totalSwipes,
    rightSwipes: a.rightSwipes + b.rightSwipes,
    leftSwipes: a.leftSwipes + b.leftSwipes,
    styleScores: addScores(a.styleScores, b.styleScores),
    climateScores: addScores(a.climateScores, b.climateScores),
    paceScores: addScores(a.paceScores, b.paceScores),
    accommodationScores: addScores(a.accommodationScores, b.accommodationScores),
    budgetSplitPreference: normalizeBudgetSplit(
      weigh("flightWeight"),
      weigh("stayWeight"),
      weigh("activitiesWeight")
    ),
    dislikeReasonCounts,
    excludedDestinations: b.excludedDestinations.reduce(
      addUniqueString,
      a.excludedDestinations
    ),
    savedDestinationIds: b.savedDestinationIds.reduce(
      addUniqueString,
      a.savedDestinationIds
    ),
    recentSignals: [...a.recentSignals, ...b.recentSignals]
      .sort((x, y) => y.timestamp.localeCompare(x.timestamp))
      .slice(0, MAX_RECENT_SIGNALS),
  };
}

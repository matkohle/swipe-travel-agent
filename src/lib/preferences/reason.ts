import { isBeachSeason } from "@/lib/preferences/beachSeason";
import { fitsBudget, type TripCost } from "@/lib/pricing/budget";
import { estimateFlightTimeText, type FlightRoute } from "@/lib/pricing/flight";
import { formatPriceRange } from "@/lib/pricing/price";
import {
  TRAVEL_STYLE_LABELS,
  formatMoney,
  type LearnedTasteProfile,
  type TravelStyle,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

/*
 * The one reason on the front of a card. It only repeats what is known: the
 * person's own choices and swipes, the trip's estimated cost and the distance.
 */
const ASKED_FOR: Record<TripKind, string> = {
  city: "city trip",
  beach: "beach",
  party: "nightlife",
  culture: "culture",
  food: "food",
  nature: "nature",
  shopping: "shopping",
  relaxing: "slow pace",
};
const GOOD_FOR: Record<TripKind, string> = {
  ...ASKED_FOR,
  city: "city walks",
  beach: "the beach",
  relaxing: "slowing down",
};

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

const joinTwo = (words: string[]) => words.slice(0, 2).join(" and ");

function describeCostProblem(
  cost: TripCost,
  { totalBudget, currency }: TripBrief
): string | null {
  if (totalBudget === undefined || cost.total <= totalBudget) return null;
  const budget = formatMoney(totalBudget, currency);
  if (fitsBudget(cost, totalBudget)) {
    const range = formatPriceRange(cost.cheapestLow, cost.cheapestHigh, currency);
    return cost.cheapestHigh <= totalBudget
      ? `${range} with the cheapest stay, so it fits your ${budget}.`
      : `${range} with the cheapest stay, so your ${budget} can be enough.`;
  }
  return `About ${formatMoney(cost.cheapestTotal, currency)} with the cheapest stay: ${formatMoney(cost.cheapestTotal - totalBudget, currency)} over budget.`;
}

function describeMatch(
  kinds: TripKind[],
  styles: TravelStyle[],
  brief: TripBrief,
  taste?: LearnedTasteProfile
): string {
  const goodFor = `ood for ${joinTwo(kinds.map((kind) => GOOD_FOR[kind]))}.`;
  if (brief.tripKinds.length > 0) {
    const matched = brief.tripKinds.filter((kind) => kinds.includes(kind));
    if (matched.length > 0) {
      return `The ${joinTwo(matched.map((kind) => ASKED_FOR[kind]))} you asked for.`;
    }
    return kinds.length > 0
      ? `Not what you asked for, but g${goodFor}`
      : "Not what you asked for.";
  }
  // A score is only above zero after saving a trip of that style.
  const [liked] = styles
    .filter((style) => (taste?.styleScores[style] ?? 0) > 0)
    .sort((a, b) => taste!.styleScores[b] - taste!.styleScores[a]);
  if (liked) {
    return `You saved other ${TRAVEL_STYLE_LABELS[liked].toLowerCase()} trips.`;
  }
  return kinds.length > 0 ? `G${goodFor}` : "";
}

export function getTripReason(params: {
  kinds: TripKind[];
  styles: TravelStyle[];
  cost: TripCost;
  route: FlightRoute;
  /** YYYY-MM-DD, to tell whether a beach is in season. */
  startDate: string;
  brief: TripBrief;
  taste?: LearnedTasteProfile;
}): string {
  const { styles, cost, route, startDate, brief, taste } = params;
  const costProblem = describeCostProblem(cost, brief);
  if (costProblem) return costProblem;

  const isTooCold =
    params.kinds.includes("beach") &&
    isBeachSeason(route.destinationIata, startDate) === false;
  // Out of season a beach is no reason to go, unless it is what was asked for.
  const askedForBeach = brief.tripKinds.includes("beach");
  const kinds =
    isTooCold && !askedForBeach
      ? params.kinds.filter((kind) => kind !== "beach")
      : params.kinds;
  if (isTooCold && askedForBeach) {
    return `Has a beach, but it is usually too cold to swim in ${MONTH.format(Date.parse(startDate))}.`;
  }
  const likedStyles = isTooCold
    ? styles.filter((style) => style !== "beach-sun")
    : styles;

  const flightTime = estimateFlightTimeText(route);
  return [
    describeMatch(kinds, likedStyles, brief, taste),
    `${flightTime.charAt(0).toUpperCase()}${flightTime.slice(1)} from ${brief.originCity}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

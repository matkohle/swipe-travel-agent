import { fitsBudget, type TripCost } from "@/lib/pricing/budget";
import { estimateFlightTimeText, type FlightRoute } from "@/lib/pricing/flight";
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

const joinTwo = (words: string[]) => words.slice(0, 2).join(" and ");

function describeCostProblem(
  cost: TripCost,
  { totalBudget, currency, includeActivities }: TripBrief
): string | null {
  if (totalBudget === undefined || cost.total <= totalBudget) return null;
  const budget = formatMoney(totalBudget, currency);
  return fitsBudget(cost, totalBudget)
    ? `Fits your ${budget} budget with the cheapest stay.`
    : `About ${formatMoney(cost.cheapestTotal, currency)} with the cheapest stay${
        includeActivities ? " and activities" : ""
      }: ${formatMoney(cost.cheapestTotal - totalBudget, currency)} over budget.`;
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
  brief: TripBrief;
  taste?: LearnedTasteProfile;
}): string {
  const { kinds, styles, cost, route, brief, taste } = params;
  const costProblem = describeCostProblem(cost, brief);
  if (costProblem) return costProblem;

  const flightTime = estimateFlightTimeText(route);
  return [
    describeMatch(kinds, styles, brief, taste),
    `${flightTime.charAt(0).toUpperCase()}${flightTime.slice(1)} from ${brief.originCity}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

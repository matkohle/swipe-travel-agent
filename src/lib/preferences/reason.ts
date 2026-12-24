import { destinationByIata } from "@/data/destinations";
import { isBeachSeason, isOutOfSeason } from "@/lib/preferences/beachSeason";
import { describeFit, type TripCost } from "@/lib/pricing/budget";
import { estimateFlightTimeText, isFarForStay, type FlightRoute } from "@/lib/pricing/flight";
import { formatPriceRange } from "@/lib/pricing/price";
import {
  TRAVEL_STYLE_LABELS,
  type LearnedTasteProfile,
  type TravelStyle,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

/*
 * The one reason on the front of a card. It only repeats what is known: the
 * person's own choices and swipes, the trip's estimated cost, the distance and
 * the good months listed in our catalogue.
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

/** About what two lines hold on a narrow phone. */
const CARD_REASON_LENGTH = 95;

const joinTwo = (words: string[]) => words.slice(0, 2).join(" and ");

function describeCostProblem(
  cost: TripCost,
  { totalBudget, currency }: TripBrief
): string | null {
  if (totalBudget === undefined || cost.total <= totalBudget) return null;
  const range = { low: cost.cheapestLow, high: cost.cheapestHigh };
  return `${formatPriceRange(range.low, range.high, currency)} with the cheapest stay: ${describeFit(range, totalBudget, currency)}.`;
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
  nights: number;
  /** Said in place of "you asked for", which would be the same on every card of a deck. */
  tagline?: string;
  brief: TripBrief;
  taste?: LearnedTasteProfile;
}): string {
  const { styles, cost, route, startDate, nights, brief, taste } = params;
  const costProblem = describeCostProblem(cost, brief);
  const isTooCold =
    params.kinds.includes("beach") &&
    isBeachSeason(route.destinationIata, startDate) === false;
  // Out of season a beach is no reason to go, unless it is what was asked for.
  const askedForBeach = brief.tripKinds.includes("beach");
  const kinds =
    isTooCold && !askedForBeach
      ? params.kinds.filter((kind) => kind !== "beach")
      : params.kinds;
  const isMatch =
    brief.tripKinds.length === 0 ||
    brief.tripKinds.some((kind) => params.kinds.includes(kind));
  const isQuiet = isOutOfSeason(route.destinationIata, startDate, brief.tripKinds);
  if (costProblem) {
    // The money comes with whatever else speaks against the trip.
    const catchFirst = !isMatch
      ? "Not what you asked for. "
      : isTooCold && askedForBeach
        ? "Too cold to swim. "
        : isQuiet
          ? "Outside its good months. "
          : "";
    return catchFirst + costProblem;
  }
  if (isTooCold && askedForBeach) {
    return `Has a beach, but it is usually too cold to swim in ${MONTH.format(Date.parse(startDate))}.`;
  }
  const likedStyles = isTooCold
    ? styles.filter((style) => style !== "beach-sun")
    : styles;

  const isAskedFor = brief.tripKinds.length > 0 && isMatch;
  const match =
    params.tagline && isAskedFor
      ? `${params.tagline}.`
      : describeMatch(kinds, likedStyles, brief, taste);
  if (!isMatch) return match; // long enough for the two lines on a card
  const flightTime = estimateFlightTimeText(route);
  if (isFarForStay(route, nights)) {
    return `${match} But ${flightTime} each way is a lot for ${nights} nights.`;
  }
  if (brief.totalBudget !== undefined) {
    const fit = describeFit(
      { low: cost.shownLow, high: cost.shownHigh },
      brief.totalBudget,
      brief.currency
    );
    return `${match} ${fit.charAt(0).toUpperCase()}${fit.slice(1)}.`;
  }
  const flight = `${flightTime.charAt(0).toUpperCase()}${flightTime.slice(1)} from ${brief.originCity}.`;
  const goodMonths = destinationByIata(route.destinationIata)?.bestMonths;
  const month = MONTH.format(Date.parse(startDate));
  const season = !goodMonths
    ? ""
    : goodMonths.includes(Number(startDate.slice(5, 7)))
      ? `${month} is one of its good months.`
      : `${month} is not one of its good months.`;
  const full = [match, flight, season].filter(Boolean).join(" ");
  // The card has two lines. The flight time is also in the details, so it gives way.
  return season && full.length > CARD_REASON_LENGTH ? `${match} ${season}` : full;
}

import {
  DESTINATIONS,
  activitiesIn,
  daysIn,
  type Destination,
} from "@/data/destinations";
import {
  attachVerifiedBookingLinks,
  buildActivityBookingLinks,
  buildFlightBookingLinks,
  resolveTripDates,
} from "@/lib/booking/links";
import { regionOfAirport } from "@/lib/constants/airports";
import { generateDestinationFallbackSvg } from "@/lib/constants/images";
import { estimateActivity } from "@/lib/pricing/activity";
import {
  BUDGET_FLEXIBILITY,
  describeBudgetGap,
  fitsBudget,
  getFullTotal,
  getTripCost,
  pickStayForBudget,
  type TripCost,
} from "@/lib/pricing/budget";
import {
  estimateFlight,
  describeFlightTime,
  isFarForStay,
  routeDistanceKm,
} from "@/lib/pricing/flight";
import { buildComfortStays, defaultStay } from "@/lib/pricing/stay";
import { hasRoughSea, isBeachSeason, isOutOfSeason } from "@/lib/preferences/beachSeason";
import { leaveOutCountries } from "@/lib/preferences/beenThere";
import { getTripReason } from "@/lib/preferences/reason";
import {
  CURRENCY_RATES_FROM_EUR,
  REGION_LABELS,
  formatMoney,
  type ActivityItem,
  type DayPlan,
  type FlightSummary,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type ItineraryCard,
  type LearnedTasteProfile,
  type StaySummary,
  type TravelStyle,
  type TripBrief,
  type TripKind,
} from "@/types/travel";

const STYLE_OF_KIND: Record<TripKind, TravelStyle> = {
  city: "city-culture",
  culture: "city-culture",
  shopping: "city-culture",
  food: "food-coffee",
  nature: "nature-hiking",
  beach: "beach-sun",
  party: "nightlife",
  relaxing: "relaxed-pace",
};

/** What swipes on this place teach about taste. */
const stylesOf = (place: Destination): TravelStyle[] => [
  ...new Set(place.kinds.map((kind) => STYLE_OF_KIND[kind])),
];

const titleOfSource = (url: string) => {
  const { hostname, pathname } = new URL(url);
  const article = decodeURIComponent(pathname.split("/").at(-1) ?? "").replaceAll("_", " ");
  if (hostname.endsWith("wikivoyage.org")) return `Wikivoyage: ${article}`;
  if (hostname.endsWith("wikipedia.org")) return `Wikipedia: ${article}`;
  return `Tourism site: ${hostname.replace(/^www\./, "")}`;
};

function isDestinationExcluded(
  template: Destination,
  excludeDestinations: string[]
): boolean {
  const cityLower = template.city.toLowerCase();
  const iataLower = template.iata.toLowerCase();
  const fullLabelLower = `${cityLower} (${iataLower})`;

  return excludeDestinations.some((raw) => {
    const norm = raw.trim().toLowerCase();
    if (!norm) return false;
    if (norm === iataLower || norm === cityLower || norm === fullLabelLower) {
      return true;
    }
    return norm.includes(`(${iataLower})`) || norm.startsWith(`${cityLower},`);
  });
}

/** Beyond this distance a trip of three days or less is not worth the journey. */
const LONG_HAUL_KM = 5000;
/** Beyond this distance the journey takes about a day each way. */
const DAY_LONG_JOURNEY_KM = 10_000;
/** Shortest stay for which such a journey is suggested early. */
/** How far over budget a trip of the wished kind may be and still come early. */
const NEARLY_FITS = 1.5;

interface TripDates {
  startDate: string;
  endDate: string;
  durationDays: number;
}

/** A template with its prices, which are the same for every budget. */
interface PricedTrip {
  template: Destination;
  flight: FlightSummary;
  stay: StaySummary;
  stayOptions: StaySummary[];
  activities: ActivityItem[];
  cost: TripCost;
  isLongHaul: boolean;
  isDayLongJourney: boolean;
  /** The plan starts on the second day, if there is a day to spare. */
  startsLater: boolean;
  /** Too long a flight for the nights there. */
  isFar: boolean;
}

/** Starts the trip with the stay that suits the budget. No price changes. */
function withStayFor(trip: PricedTrip, budget?: number): PricedTrip {
  if (budget === undefined) return trip;
  const otherCosts = trip.activities.reduce(
    (sum, activity) => sum + activity.price.amount,
    trip.flight.price.amount
  );
  const stay = pickStayForBudget(trip.stayOptions, otherCosts, budget);
  return {
    ...trip,
    stay,
    cost: getTripCost({ flight: trip.flight, stay, stayOptions: trip.stayOptions }),
  };
}

/** Strong enough that a larger budget leads to other places, not only to better hotels. */
const BUDGET_USE_WEIGHT = 40;

/** Best for trips that use most of the budget, falling off towards very cheap or too expensive. */
function scoreBudgetUse(total: number, budget: number): number {
  const share = total / budget;
  if (share > BUDGET_FLEXIBILITY) return 0;
  return Math.min(1, share / 0.7) * BUDGET_USE_WEIGHT;
}

interface RankedTrip extends PricedTrip {
  score: number;
}

/** What a trip depends on. The budget is left out so it cannot influence a price. */
type PricingBrief = Pick<
  TripBrief,
  "originIata" | "travelers" | "currency" | "includeActivities"
>;

function priceTemplate(
  template: Destination,
  brief: PricingBrief,
  { startDate, endDate, durationDays }: TripDates
): PricedTrip {
  const { travelers, currency } = brief;
  const originIata = brief.originIata.toUpperCase();
  const place = { city: template.city, country: template.country };
  const route = {
    originIata,
    destinationIata: template.iata,
    destinationRegion: template.region,
  };

  const flight: FlightSummary = {
    airline: "Airline open",
    routeSummary: `${originIata} → ${template.iata}`,
    durationText: describeFlightTime(route),
    originIata,
    destinationIata: template.iata,
    departureDate: startDate,
    returnDate: endDate,
    isLivePrice: false,
    price: estimateFlight({
      ...route,
      departureDate: startDate,
      travelers,
      currency,
    }),
    bookingLinks: buildFlightBookingLinks({
      originIata,
      destinationIata: template.iata,
      startDate,
      endDate,
      travelers,
      currency,
    }),
  };
  const stayOptions = buildComfortStays({
    ...place,
    neighborhood: template.stayArea,
    type: template.stayType,
    checkIn: startDate,
    checkOut: endDate,
    nights: durationDays,
    travelers,
    currency,
  });
  const stay = defaultStay(stayOptions);
  // Without a departure nothing may depend on how far away a place is.
  const isDayLongJourney =
    originIata !== "" && routeDistanceKm(route) > DAY_LONG_JOURNEY_KM;
  const month = Number(startDate.slice(5, 7));
  const startsLater =
    isDayLongJourney ||
    (originIata !== "" && losesFirstMorning(template, month, routeDistanceKm(route)));
  const { days: planDays } = schedulePlans(
    template.days.length,
    durationDays,
    startsLater,
    isLastDayFull(template, month)
  );
  const days = daysIn(template, month);
  const activities: ActivityItem[] = brief.includeActivities
    ? activitiesIn(template, month).flatMap((activity) => {
        const index = days.findIndex((day) => day.activities.includes(activity.id));
        const day = planDays[Math.max(index, 0)];
        // A short trip has no room for the days at the end of the plan.
        if (day === undefined) return [];
        if (day === durationDays + 1 && isTooMuchForLastDay(activity)) return [];
        return {
          id: activity.id,
          title: activity.title,
          day,
          timeOfDay: activity.time,
          durationText: activity.duration,
          description: activity.about,
          price: estimateActivity({
            ...place,
            travelers,
            currency,
            typicalEur: activity.eur,
          }),
          bookingLinks: buildActivityBookingLinks({
            city: template.city,
            activityTitle: activity.title,
          }),
        };
      })
    : [];

  return {
    template,
    flight,
    stay,
    stayOptions,
    activities,
    cost: getTripCost({ flight, stay, stayOptions }),
    isLongHaul: routeDistanceKm(route) > LONG_HAUL_KM,
    isDayLongJourney,
    startsLater,
    isFar: originIata !== "" && isFarForStay(route, durationDays),
  };
}

/** How well a priced trip suits the brief and the learned taste. */
function scoreTrip(
  { template, cost, isLongHaul }: PricedTrip,
  brief: TripBrief,
  { startDate, durationDays }: TripDates,
  tasteProfile?: LearnedTasteProfile
): number {
  const budget = brief.totalBudget;
  const rate = CURRENCY_RATES_FROM_EUR[brief.currency];
  const originRegion = regionOfAirport(brief.originIata) ?? "europe";
  let score = 0;

  // S1: Explicit region preference
  if (brief.preferredRegion !== "anywhere") {
    score += template.region === brief.preferredRegion ? 40 : -20;
  } else if (originRegion === template.region) {
    // Gentle preference for natural regional proximity on tight budgets
    score += budget !== undefined && budget / rate < 1400 ? 6 : 2;
  }

  // S1: The more of the wished kinds a trip covers, the better
  for (const kind of brief.tripKinds) {
    if (template.kinds.includes(kind)) {
      score += 9;
    }
  }

  if (template.bestMonths.includes(Number(startDate.slice(5, 7)))) score += 16;

  // S1: Fits as shown, or only with the simplest stay
  if (budget === undefined) {
    // Nothing to compare with
  } else {
    score += scoreBudgetUse(cost.total, budget);
  }

  // S1/S2: Distance & price sensitivity from dislike counts
  const tooFarCount = tasteProfile?.dislikeReasonCounts["too-far"] ?? 0;
  if (tooFarCount > 0 && originRegion !== template.region) {
    score -= 6 * Math.min(3, tooFarCount);
  }
  const tooPriceyCount = tasteProfile?.dislikeReasonCounts["too-pricey"] ?? 0;
  if (tooPriceyCount > 0) {
    if (budget === undefined) {
      const eurPerPerson = cost.total / rate / brief.travelers;
      score -= Math.min(3, tooPriceyCount) * (eurPerPerson / 500);
    } else if (cost.total > budget * 0.88) {
      score -= 3 * Math.min(3, tooPriceyCount);
    }
  }

  // S2: Learned taste affinities
  if (tasteProfile) {
    for (const style of stylesOf(template)) {
      score += (tasteProfile.styleScores[style] ?? 0) * 2.4;
    }
    score += (tasteProfile.climateScores[template.climate] ?? 0) * 2.0;
    score += (tasteProfile.paceScores[template.pace] ?? 0) * 1.8;
    score += (tasteProfile.accommodationScores[template.stayType] ?? 0) * 2.0;
  }

  // Short-trip feasibility bonus/nudge
  if (durationDays <= 4 && !isLongHaul) {
    score += 4;
  } else if (durationDays <= 3 && isLongHaul) {
    score -= 10;
  }

  return score;
}

function lowercaseFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function selectWildcardCandidate(
  remaining: PricedTrip[],
  primary: PricedTrip[],
  brief: TripBrief
): { candidate: PricedTrip; wildcardReason: string } | null {
  if (remaining.length === 0) return null;

  // Respect explicit region choice if viable alternatives exist in that region
  const regionFiltered =
    brief.preferredRegion !== "anywhere"
      ? remaining.filter((item) => item.template.region === brief.preferredRegion)
      : remaining;
  const candidatePool = regionFiltered.length > 0 ? regionFiltered : remaining;

  const primaryClimates = new Set(primary.map((p) => p.template.climate));
  const primaryPaces = new Set(primary.map((p) => p.template.pace));
  const primaryRegions = new Set(primary.map((p) => p.template.region));
  const primaryStyles = new Set(primary.flatMap((p) => stylesOf(p.template)));

  const rankedWildcards = candidatePool
    .map((candidate) => {
      let contrastScore = 0;
      if (!primaryClimates.has(candidate.template.climate)) contrastScore += 8;
      if (!primaryPaces.has(candidate.template.pace)) contrastScore += 6;
      if (
        brief.preferredRegion === "anywhere" &&
        !primaryRegions.has(candidate.template.region)
      ) {
        contrastScore += 5;
      }
      const novelStyles = stylesOf(candidate.template).filter(
        (s) => !primaryStyles.has(s)
      ).length;
      contrastScore += novelStyles * 4;
      if (candidate.cost.total <= (brief.totalBudget ?? Infinity) * 0.92) {
        contrastScore += 4;
      }
      return { candidate, contrastScore };
    })
    .sort((a, b) => b.contrastScore - a.contrastScore);

  const chosen = rankedWildcards[0].candidate;
  const wildcardReason = `Something different: ${lowercaseFirst(chosen.template.contrast)}.`;

  return { candidate: chosen, wildcardReason };
}

/**
 * On which day of the trip each prepared day falls. A trip of four nights has five
 * days, the last prepared one is the way home, and a day-long journey takes day one.
 */
function schedulePlans(
  planCount: number,
  nights: number,
  /** Whether the first day goes to the journey, if there is a day to spare. */
  startsLater: boolean,
  isLastFull: boolean
): { days: number[]; free: { from: number; to: number } | null; home: number | null } {
  const lastDay = Math.min(30, nights + 1);
  const first = startsLater && lastDay > planCount ? 2 : 1;
  const days = Array.from({ length: planCount }, (_, index) => first + index).filter(
    (day) => day <= lastDay
  );
  const from = first + planCount - 1;
  if (from >= lastDay) return { days, free: null, home: null };
  if (isLastFull) {
    // A full day does not go on the day of the flight home.
    const free = from + 1 < lastDay ? { from: from + 1, to: lastDay - 1 } : null;
    return { days, free, home: lastDay };
  }
  days[planCount - 1] = lastDay;
  return { days, free: { from, to: lastDay - 1 }, home: null };
}

/** Too much for the day of the flight home: an evening, a long afternoon or most of a day. */
const isTooMuchForLastDay = ({ time, duration }: { time: string; duration: string }) =>
  time === "Evening" || parseFloat(duration) >= (time === "Afternoon" ? 4 : 5);

/** Hours that do not go together with a flight home, while there are days to spare. */
const FULL_LAST_DAY_HOURS = 3;
/** About three hours in the air: the morning in town is then gone. */
const LONG_MORNING_KM = 2000;

function isLastDayFull(template: Destination, month: number): boolean {
  const last = daysIn(template, month).at(-1);
  return activitiesIn(template, month).some(
    (activity) =>
      last?.activities.includes(activity.id) &&
      (isTooMuchForLastDay(activity) || parseFloat(activity.duration) >= FULL_LAST_DAY_HOURS)
  );
}

/** Whether the plan's first morning would pass on the plane. */
function losesFirstMorning(template: Destination, month: number, km: number): boolean {
  const [first] = daysIn(template, month);
  return (
    km > LONG_MORNING_KM &&
    activitiesIn(template, month).some(
      (activity) => first.activities.includes(activity.id) && activity.time === "Morning"
    )
  );
}

/** Days nobody planned become one block of free days instead of made-up filler. */
function buildDayByDay(
  trip: PricedTrip,
  nights: number,
  includedActivityIds: Set<string>,
  cardPrefix: string,
  month: number
): DayPlan[] {
  const dayPlans = daysIn(trip.template, month);
  const { days, free, home } = schedulePlans(
    dayPlans.length,
    nights,
    trip.startsLater,
    isLastDayFull(trip.template, month)
  );
  const plans: DayPlan[] = days.map((day, index) => ({
    day,
    title: dayPlans[index].title,
    summary: dayPlans[index].text,
    neighborhoods: dayPlans[index].areas,
    activityIds: dayPlans[index].activities
      .map((suffix) => `${cardPrefix}-${suffix}`)
      .filter((id) => includedActivityIds.has(id)),
  }));
  if (days[0] === 2) {
    plans.push({
      day: 1,
      title: trip.isDayLongJourney ? "On the way" : "Arrive and settle in",
      summary: trip.isDayLongJourney
        ? "The journey takes about a day, so the plan starts on day 2."
        : "A good part of the day goes to the flight, so the plan starts on day 2.",
      neighborhoods: [],
      activityIds: [],
    });
  }
  if (free) {
    const count = free.to - free.from + 1;
    plans.push({
      day: free.from,
      ...(count > 1 ? { lastDay: free.to } : {}),
      title: count === 1 ? "A free day" : `${count} free days`,
      summary: trip.template.swimMonths?.includes(month) &&
          !trip.template.roughMonths?.includes(month)
        ? "Time for the beach. Nothing else is planned."
        : "Nothing planned. Go back to what you liked, or do nothing.",
      neighborhoods: [],
      activityIds: [],
    });
  }
  if (home) {
    plans.push({
      day: home,
      title: "The way home",
      summary: "Nothing planned, as it is the day you leave.",
      neighborhoods: [],
      activityIds: [],
    });
  }
  return plans.sort((a, b) => a.day - b.day);
}

interface BuildOfflineCardParams {
  trip: PricedTrip;
  brief: TripBrief;
  dates: TripDates;
  batchIndex: number;
  isWildcard: boolean;
  wildcardReason?: string;
}

function buildOfflineCard({
  trip,
  brief,
  dates,
  batchIndex,
  isWildcard,
  wildcardReason,
}: BuildOfflineCardParams): ItineraryCard {
  const { template, flight, stay, stayOptions, cost } = trip;
  const { startDate, endDate, durationDays } = dates;
  const cardId = `offline-${template.slug}-${flight.originIata.toLowerCase()}-${startDate}-b${batchIndex}`;
  const activities = trip.activities.map((activity) => ({
    ...activity,
    id: `${cardId}-${activity.id}`,
  }));

  const fullTotal = getFullTotal(trip);
  const baseCard: ItineraryCard = {
    id: cardId,
    destinationCity: template.city,
    destinationCountry: template.country,
    destinationIata: template.iata,
    region: template.region,
    tagline: template.tagline,
    durationDays,
    travelers: brief.travelers,
    resolvedStartDate: startDate,
    resolvedEndDate: endDate,
    currency: brief.currency,
    estimatedTotal: fullTotal,
    ...(brief.totalBudget !== undefined
      ? { budgetDelta: Math.round(brief.totalBudget - fullTotal) }
      : {}),
    vibeTags: template.tags,
    styles: stylesOf(template),
    kinds: template.kinds,
    climate: template.climate,
    pace: template.pace,
    honestTradeOff: [
      trip.isFar &&
        `The flight is long for ${durationDays} nights: ${flight.durationText}, each way.`,
      template.kinds.includes("beach") &&
        isBeachSeason(template.iata, startDate) === false &&
        "It is usually too cold to swim here at this time of year.",
      template.downside,
    ]
      .filter(Boolean)
      .join(" "),
    whyThisFits: getTripReason({
      kinds: template.kinds,
      styles: stylesOf(template),
      cost,
      route: { ...flight, destinationRegion: template.region },
      startDate,
      // A flight too long for the stay is named in the catch, right below.
      nights: Number.POSITIVE_INFINITY,
      // The card and the price say what the budget means for this trip.
      brief: { ...brief, totalBudget: undefined },
    }),
    isWildcard,
    ...(isWildcard && wildcardReason ? { wildcardReason } : {}),
    heroImageUrl: template.photo.url,
    heroImageFallbackUrl: generateDestinationFallbackSvg(
      template.city,
      template.country,
      template.photo.color
    ),
    heroImageAlt: template.photo.alt,
    heroAccentColor: template.photo.color,
    flight,
    stay,
    stayOptions,
    activities,
    dayByDay: buildDayByDay(
      trip,
      durationDays,
      new Set(activities.map((activity) => activity.id)),
      cardId,
      Number(startDate.slice(5, 7))
    ),
    sources: template.sources.map((url) => ({ title: titleOfSource(url), url })),
    providerUsed: "demo",
    groundingMode: "offline-demo",
  };

  return attachVerifiedBookingLinks(baseCard, brief);
}

function findTemplates(
  originIata: string,
  excludeDestinations: string[],
  excludeCountries: string[]
): Destination[] {
  const open = DESTINATIONS.filter(
    (template) =>
      template.iata !== originIata.toUpperCase() &&
      !isDestinationExcluded(template, excludeDestinations)
  );
  const byTrip = open.map((template) => ({
    template,
    destinationCity: template.city,
    destinationCountry: template.country,
    destinationIata: template.iata,
  }));
  return leaveOutCountries(byTrip, excludeCountries).map(({ template }) => template);
}

/**
 * The trips to chosen places, in this order, e.g. for a shared deck. An empty
 * `originIata`, or one that is the place itself, gives a trip whose flight must
 * not be shown.
 */
export function buildPlaceCards(iatas: string[], brief: TripBrief): ItineraryCard[] {
  const resolved = resolveTripDates(brief);
  const dates: TripDates = {
    ...resolved,
    durationDays: Math.min(30, resolved.durationDays),
  };
  return iatas.flatMap((iata) => {
    const template = DESTINATIONS.find((place) => place.iata === iata);
    if (!template) return [];
    const own = template.iata === brief.originIata ? { ...brief, originIata: "" } : brief;
    return buildOfflineCard({
      trip: withStayFor(priceTemplate(template, own, dates), own.totalBudget),
      brief: own,
      dates,
      batchIndex: 0,
      isWildcard: false,
    });
  });
}

/** Says why nothing from the wished-for region shows up, if that is the switch. */
function describeVisitedRegion(
  { originIata, preferredRegion }: TripBrief,
  excludeCountries: string[]
): string | undefined {
  if (preferredRegion === "anywhere" || excludeCountries.length === 0) {
    return undefined;
  }
  const isThere = (template: Destination) => template.region === preferredRegion;
  if (findTemplates(originIata, [], excludeCountries).some(isThere)) return undefined;
  return `Every built-in place in ${REGION_LABELS[preferredRegion]} is in a country you have been to.`;
}

/** Says what the nearest miss is when nothing in the wished-for region fits. */
function describeRegionGap(
  trips: PricedTrip[],
  brief: TripBrief
): string | undefined {
  const { totalBudget, currency, preferredRegion } = brief;
  if (preferredRegion === "anywhere" || totalBudget === undefined) {
    return undefined;
  }
  const [cheapest] = trips
    .filter((trip) => trip.template.region === preferredRegion)
    .sort((a, b) => a.cost.cheapestTotal - b.cost.cheapestTotal);
  if (!cheapest || fitsBudget(cheapest.cost, totalBudget)) {
    return undefined;
  }
  const gap = cheapest.cost.cheapestTotal - totalBudget;
  return `Nothing in ${REGION_LABELS[preferredRegion]} fits ${formatMoney(totalBudget, currency)}: the cheapest there is ${cheapest.template.city}, about ${formatMoney(gap, currency)} over budget.`;
}

/**
 * Curated trips with estimated prices, without network, key or AI. The budget
 * only decides which trips come first: those that fit, then the cheapest others.
 */
export function generateOfflineBatch(
  req: GenerateItinerariesRequest,
  customNotice?: string
): GenerateItinerariesResponse {
  const {
    brief,
    tasteProfile,
    excludeDestinations = [],
    excludeCountries = [],
    count = 4,
    batchIndex = 0,
  } = req;
  const resolved = resolveTripDates(brief);
  const dates: TripDates = {
    ...resolved,
    durationDays: Math.min(30, resolved.durationDays),
  };

  const respond = (
    itineraries: ItineraryCard[],
    notice?: string
  ): GenerateItinerariesResponse => ({
    itineraries,
    providerUsed: "demo",
    groundingMode: "offline-demo",
    generatedAt: new Date().toISOString(),
    ...(notice ? { notice } : {}),
    diagnostics: {
      aiProvider: "none",
      travelDataEngine: "none",
      livePriceCount: 0,
      directListingCount: 0,
    },
  });

  /** 2 for a match, 1 for a cold or rough beach, a resort out of season or a journey too long for the stay, 0 for no match. */
  const kindMatch = ({ template, isFar }: PricedTrip) => {
    if (brief.tripKinds.length === 0) return isFar ? 1 : 2;
    const matches = brief.tripKinds.filter((kind) => template.kinds.includes(kind));
    if (matches.length === 0) return 0;
    if (isFar) return 1;
    const isOnlyBadBeach =
      matches.every((kind) => kind === "beach") &&
      (isBeachSeason(template.iata, dates.startDate) === false ||
        hasRoughSea(template.iata, dates.startDate));
    return isOnlyBadBeach ||
      isOutOfSeason(template.iata, dates.startDate, brief.tripKinds)
      ? 1
      : 2;
  };
  const ranked: RankedTrip[] = findTemplates(
    brief.originIata,
    excludeDestinations,
    excludeCountries
  )
    .map((template) => {
      const trip = withStayFor(priceTemplate(template, brief, dates), brief.totalBudget);
      return {
        ...trip,
        score: scoreTrip(trip, brief, dates, tasteProfile),
      };
    })
    .sort((a, b) => {
      const byKind = kindMatch(b) - kindMatch(a);
      if (byKind !== 0) return byKind;
      if (Math.abs(b.score - a.score) > 0.01) {
        return b.score - a.score;
      }
      const aHash = (a.template.slug.charCodeAt(0) + batchIndex) % 13;
      const bHash = (b.template.slug.charCodeAt(0) + batchIndex) % 13;
      return bHash - aHash;
    });

  if (ranked.length === 0) return respond([], customNotice);

  const isWishedRegion = (trip: PricedTrip) =>
    Number(trip.template.region === brief.preferredRegion);
  const fits = (trip: PricedTrip) => fitsBudget(trip.cost, brief.totalBudget);
  const isWished = (trip: PricedTrip) =>
    brief.tripKinds.length === 0 || kindMatch(trip) > 0;
  const isNearlyFitting = (trip: PricedTrip) =>
    trip.cost.cheapestTotal <= (brief.totalBudget ?? Infinity) * NEARLY_FITS;
  const byCost = (a: PricedTrip, b: PricedTrip) =>
    isWishedRegion(b) - isWishedRegion(a) ||
    a.cost.cheapestTotal - b.cost.cheapestTotal;

  // The wished kind first, unless it is far too expensive. Then what else fits.
  const fitting = ranked.filter((trip) => fits(trip) && isWished(trip));
  const over = ranked.filter((trip) => !fits(trip)).sort(byCost);
  const isEarly = (trip: PricedTrip) =>
    brief.tripKinds.length > 0 && isWished(trip) && isNearlyFitting(trip);
  const others = [
    ...over.filter(isEarly),
    ...ranked.filter((trip) => fits(trip) && !isWished(trip)),
    ...over.filter((trip) => !isEarly(trip)),
  ];

  const targetCount = Math.max(1, count);
  // Someone who asked for a kind of trip gets that kind, not a surprise.
  const hasRoomForWildcard =
    brief.tripKinds.length === 0 &&
    targetCount >= 2 &&
    fitting.length >= targetCount;
  const primary = fitting.slice(0, targetCount - (hasRoomForWildcard ? 1 : 0));
  const wildcard = hasRoomForWildcard
    ? selectWildcardCandidate(
        fitting.slice(primary.length).filter((trip) => !trip.isFar),
        primary,
        brief
      )
    : null;

  const selected: Array<{ trip: PricedTrip; wildcardReason?: string }> =
    primary.map((trip) => ({ trip }));
  if (wildcard) {
    selected.splice(Math.min(2, selected.length), 0, {
      trip: wildcard.candidate,
      wildcardReason: wildcard.wildcardReason,
    });
  }
  for (const trip of others.slice(0, targetCount - selected.length)) {
    selected.push({ trip });
  }

  const notice = [
    describeBudgetGap(
      ranked.map((trip) => trip.cost),
      brief.totalBudget,
      brief.currency
    ),
    describeRegionGap(ranked, brief),
    describeVisitedRegion(brief, excludeCountries),
    customNotice,
  ]
    .filter(Boolean)
    .join(" ");

  return respond(
    selected.map(({ trip, wildcardReason }) =>
      buildOfflineCard({
        trip,
        brief,
        dates,
        batchIndex,
        isWildcard: wildcardReason !== undefined,
        wildcardReason,
      })
    ),
    notice
  );
}

export type DiscoverFilter =
  | "for-you"
  | "weekend"
  | "under-budget"
  | "hidden-gems"
  | TripKind;

/** Places many travellers have on their list anyway. The others count as hidden gems. */
const WELL_KNOWN = new Set(
  ("AMS ATH BCN BER BKK CPH CPT CUN DPS DUB DXB EDI FCO HKG HKT HNL IST JFK KIX LAS " +
    "LAX LIS LON LHR MAD MIA MLE MXP NCE NRT HND CDG PRG RAK SFO ICN SIN SYD VCE VIE").split(" ")
);
const WEEKEND_NIGHTS = 3;

/** A steady small shuffle, so that the same seed gives the same feed. */
function shuffleScore(slug: string, seed: number): number {
  let hash = 2166136261 ^ (seed * 16777619);
  for (const letter of slug) {
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  }
  return ((hash >>> 0) / 0xffffffff - 0.5) * 16;
}

/** Trips that do not fit come last, the cheapest of them first. */
const overBudgetMalus = (cost: TripCost, budget?: number): number =>
  budget === undefined || fitsBudget(cost, budget)
    ? 0
    : 60 + (cost.cheapestTotal / budget) * 60;

/** How much two places close together in the feed cost, by what they have in common. */
const SAME_COUNTRY = 26;
const SAME_FIRST_KIND = 9;
const NEIGHBOURS = 3;

/** Keeps the best first, but does not show places of one sort in a row. */
function mixPlaces<T extends { trip: PricedTrip; score: number }>(ranked: T[]): T[] {
  const left = [...ranked];
  const mixed: T[] = [];
  while (left.length > 0) {
    const before = mixed.slice(-NEIGHBOURS).map(({ trip }) => trip.template);
    const worth = ({ trip: { template }, score }: T) =>
      before.reduce(
        (sum, other) =>
          sum -
          (other.country === template.country ? SAME_COUNTRY : 0) -
          (other.kinds[0] === template.kinds[0] ? SAME_FIRST_KIND : 0),
        score
      );
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    left.splice(left.indexOf(best), 1);
    mixed.push(best);
  }
  return mixed;
}

/** Trips to scroll through, instantly and without a request. Prices are estimates. */
export function generateDiscoverFeed(params: {
  brief: TripBrief;
  tasteProfile?: LearnedTasteProfile;
  excludeDestinations?: string[];
  excludeCountries?: string[];
  filter?: DiscoverFilter;
  seed?: number;
}): ItineraryCard[] {
  const { tasteProfile, filter = "for-you", seed = 0 } = params;
  const planned = resolveTripDates(params.brief);
  const brief: TripBrief =
    filter === "weekend"
      ? {
          ...params.brief,
          timeframeMode: "flexible",
          flexibleDays: WEEKEND_NIGHTS,
          ...(params.brief.timeframeMode === "exact"
            ? { flexibleWindow: "Next 3 months" }
            : {}),
        }
      : params.brief;
  const resolved = filter === "weekend" ? resolveTripDates(brief) : planned;
  const dates: TripDates = {
    ...resolved,
    durationDays: Math.min(30, resolved.durationDays),
  };

  const ranked = findTemplates(
    brief.originIata,
    params.excludeDestinations ?? [],
    params.excludeCountries ?? []
  )
    .filter((template) => {
      if (filter === "hidden-gems") return !WELL_KNOWN.has(template.iata);
      if (filter === "for-you" || filter === "weekend" || filter === "under-budget") {
        return true;
      }
      return template.kinds.includes(filter);
    })
    .map((template) => {
      const trip = withStayFor(priceTemplate(template, brief, dates), brief.totalBudget);
      const isBadFit =
        trip.isFar ||
        (filter === "beach" &&
          (isBeachSeason(template.iata, dates.startDate) === false ||
            hasRoughSea(template.iata, dates.startDate)));
      return {
        trip,
        score:
          scoreTrip(trip, brief, dates, tasteProfile) +
          shuffleScore(template.slug, seed) -
          (isBadFit ? 50 : 0) -
          overBudgetMalus(trip.cost, brief.totalBudget),
      };
    })
    .filter(
      ({ trip }) =>
        filter !== "under-budget" ||
        trip.cost.total <= (brief.totalBudget ?? Number.POSITIVE_INFINITY)
    )
    .sort((a, b) => b.score - a.score);

  return mixPlaces(ranked).map(({ trip }) => ({
      ...buildOfflineCard({ trip, brief, dates, batchIndex: seed, isWildcard: false }),
      id: `discover-${trip.template.slug}-${brief.originIata}-${dates.startDate}-${dates.durationDays}`,
    }));
}

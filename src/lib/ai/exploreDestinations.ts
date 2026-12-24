import { z } from "zod";
import { destinationByName } from "@/data/destinations";
import { askModel } from "@/lib/ai/askModel";
import { resolveTripDates } from "@/lib/booking/links";
import { roomsFor } from "@/lib/pricing/stay";
import { searchKiwi } from "@/lib/search/open/kiwi";
import {
  REGION_LABELS,
  TRIP_KIND_LABELS,
  type GenerateItinerariesRequest,
  type UserApiKeys,
} from "@/types/travel";

const IDEAS = 12;
/** Beyond this share of the budget for the flight alone, little is left for the stay. */
const MAX_FLIGHT_SHARE = 0.7;

const IdeaSchema = z.object({
  city: z.string().min(2).max(60),
  country: z.string().min(2).max(60),
  iata: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((code) => code.toUpperCase()),
  /** Typical price of a decent double room, only used to rank the ideas. */
  roomNight: z.number().positive().max(100_000).optional().catch(undefined),
});
export type DestinationIdea = z.infer<typeof IdeaSchema>;
const IdeasSchema = z.object({ destinations: z.array(z.unknown()).min(1) });

function buildPrompt(req: GenerateItinerariesRequest): string {
  const { brief, tasteProfile, excludeDestinations } = req;
  const { startDate, endDate, durationDays } = resolveTripDates(brief);
  const liked = Object.entries(tasteProfile?.styleScores ?? {})
    .filter(([, score]) => score > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 4)
    .map(([style]) => style);
  return [
    `From: ${brief.originCity} (${brief.originIata})`,
    `Dates: ${startDate} to ${endDate}, ${durationDays} nights, ${brief.travelers} travellers`,
    brief.totalBudget
      ? `Budget for everyone, flights and stay: ${brief.totalBudget} ${brief.currency}`
      : "Budget: open",
    `Region: ${brief.preferredRegion === "anywhere" ? "anywhere" : REGION_LABELS[brief.preferredRegion]}`,
    `Kind of trip: ${brief.tripKinds.map((kind) => TRIP_KIND_LABELS[kind]).join(", ") || "anything"}`,
    ...(liked.length > 0 ? [`Liked before: ${liked.join(", ")}`] : []),
    ...(excludeDestinations.length > 0
      ? [`Do not suggest: ${excludeDestinations.slice(0, 80).join(", ")}`]
      : []),
  ].join("\n");
}

const SYSTEM = `You suggest where to travel. Answer with JSON only: {"destinations":[{"city":string,"country":string,"iata":string,"roomNight":number}]}.
Give ${IDEAS} different cities or islands, best first. "iata" is the airport people really use to get there. "roomNight" is the typical price of a decent double room in the traveller's currency.
Choose places that suit the season on these dates, the kind of trip and the length of the stay, and that can realistically be reached and stayed at for about the budget: with a small budget close and cheap places, with a large one also far or expensive ones. Mix well-known places with less obvious ones. Never repeat a country more than twice.`;

/**
 * The AI only says where to look. Real fares then decide which places are worth
 * showing, so the result fits the budget without anyone inventing a price.
 */
export async function exploreDestinations(
  req: GenerateItinerariesRequest,
  keys: UserApiKeys,
  wanted: number
): Promise<DestinationIdea[]> {
  const { brief } = req;
  const answer = await askModel({
    keys,
    provider: req.preferredProvider,
    system: SYSTEM,
    turns: [{ role: "user", text: buildPrompt(req) }],
    schema: IdeasSchema,
  });
  // One idea without a usable airport must not cost the others.
  const destinations = answer.destinations.flatMap((raw): DestinationIdea[] => {
    const idea = IdeaSchema.safeParse(raw);
    return idea.success ? [idea.data] : [];
  });
  const ideas = destinations.filter(
    (idea, index) =>
      idea.iata !== brief.originIata &&
      destinations.findIndex((other) => other.iata === idea.iata) === index
  );
  const { startDate, endDate, durationDays } = resolveTripDates(brief);
  const priced = await Promise.all(
    ideas.map(async (idea, rank) => {
      const fare = await searchKiwi({
        from: brief.originIata,
        to: idea.iata,
        departure: startDate,
        returnDate: endDate,
        travelers: brief.travelers,
        currency: brief.currency,
      }).then(
        (flights) => flights[0]?.price ?? null,
        () => undefined
      );
      return { idea, rank, fare };
    })
  );
  const budget = brief.totalBudget;
  const distanceFromBudget = ({ idea, fare }: (typeof priced)[number]) => {
    if (budget === undefined || !fare) return 0.3;
    const total =
      fare + (idea.roomNight ?? 0) * roomsFor(brief.travelers) * durationDays;
    // Going over hurts more than leaving something unspent.
    const share = total / budget;
    return share > 1 ? (share - 1) * 2 : (1 - share) * 0.6;
  };
  return priced
    // Null means that nobody flies there on these days. Undefined means no answer.
    .filter(({ fare }) => fare !== null)
    .filter(
      ({ fare }) =>
        budget === undefined || !fare || fare <= budget * MAX_FLIGHT_SHARE
    )
    .sort(
      (a, b) =>
        distanceFromBudget(a) + a.rank * 0.03 - (distanceFromBudget(b) + b.rank * 0.03)
    )
    .slice(0, wanted)
    .map(({ idea }) => idea);
}

/** Places Drift already has a checked plan and photo for. */
export const isInCatalogue = (idea: DestinationIdea): boolean =>
  destinationByName(idea.city) !== undefined;

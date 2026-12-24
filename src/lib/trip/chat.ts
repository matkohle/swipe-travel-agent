import { z } from "zod";
import { destinationByIata } from "@/data/destinations";
import { askModel, type ChatTurn } from "@/lib/ai/askModel";
import { getTripCost, getFullTotal } from "@/lib/pricing/budget";
import { OpenServerError } from "@/lib/search/open/mcp";
import { searchTrivago } from "@/lib/search/open/trivago";
import { findKiwiFlight, liveStayToSummary } from "@/lib/search/travelEngines";
import { briefOf, checkPrices } from "@/lib/trip/checkPrices";
import {
  MAX_STAY_OPTIONS,
  withNewTotals,
  withPickedHotel,
} from "@/lib/trip/pickHotel";
import { buildFlightBookingLinks, buildStayBookingLinks } from "@/lib/booking/links";
import { livePrice } from "@/lib/pricing/price";
import type {
  AIProviderChoice,
  DayPlan,
  FlightSummary,
  ItineraryCard,
  StaySummary,
  UserApiKeys,
} from "@/types/travel";

const MS_PER_DAY = 86_400_000;

const HotelWishSchema = z.object({
  minRating: z.number().min(0).max(10).optional().catch(undefined),
  maxNightlyPrice: z.number().positive().optional().catch(undefined),
  minNightlyPrice: z.number().positive().optional().catch(undefined),
});
const DaySchema = z.object({
  day: z.number().int().min(1).max(30),
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(600),
  neighborhoods: z.array(z.string().max(80)).max(6).default([]).catch([]),
});
export const TripAnswerSchema = z.object({
  reply: z.string().default(""),
  /** What Drift should look up before the final answer. */
  lookUp: z
    .object({
      hotels: HotelWishSchema.nullish(),
      nonstopFlight: z.boolean().nullish(),
    })
    .nullish(),
  /** Numbers of hotels from the list Drift gave, to show for comparison. */
  showHotels: z.array(z.number().int()).max(MAX_STAY_OPTIONS).nullish(),
  change: z
    .object({
      hotel: z.number().int().nullish(),
      takeNonstopFlight: z.boolean().nullish(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
      nights: z.number().int().min(1).max(21).nullish(),
      days: z.array(DaySchema).max(30).nullish(),
    })
    .nullish(),
});
export type TripAnswer = z.infer<typeof TripAnswerSchema>;

export interface TripChatResult {
  reply: string;
  /** The trip after the change, if there was one. */
  card?: ItineraryCard;
  hotels: StaySummary[];
}

const SYSTEM = `You help with one planned trip in the travel app Drift. Answer in the language of the traveller, friendly and short, with JSON only:
{"reply":string,"lookUp":{"hotels":{"minRating":number,"maxNightlyPrice":number,"minNightlyPrice":number}|null,"nonstopFlight":boolean}|null,"showHotels":number[]|null,"change":{"hotel":number|null,"takeNonstopFlight":boolean,"startDate":"YYYY-MM-DD"|null,"nights":number|null,"days":[{"day":number,"title":string,"summary":string,"neighborhoods":string[]}]|null}|null}

Rules:
- Hotels, flights and their prices come only from the lists Drift gives you. Never name a hotel, airline or price that is not in them. If you need hotels or a nonstop flight that are not listed yet, set "lookUp" and leave "change" empty: Drift searches and asks you again.
- "hotel" and "showHotels" use the numbers of the hotel list. Use "showHotels" to compare and "change.hotel" only if the traveller chose one.
- If the traveller wants more, other, better, cheaper or closer hotels, always set "lookUp.hotels", even if some hotels are listed already.
- Write every price with its currency.
- Change only what was asked for. With "nights" or "startDate" Drift looks up all prices again. If you change the length or the plan, give all days in "days".
- For another destination, say that a new search finds it, and do not change this trip.
- You may answer general questions about the place from your own knowledge. Say when you are not sure, and never present opening hours or prices of sights as checked.
- "minRating" is out of 10.`;

function describeTrip(card: ItineraryCard): string {
  const { flight, stay } = card;
  const basis = (item: { price: { basis: string } }) =>
    item.price.basis === "estimate" ? "estimate" : "looked up";
  return JSON.stringify({
    destination: `${card.destinationCity}, ${card.destinationCountry}`,
    dates: `${card.resolvedStartDate} to ${card.resolvedEndDate}, ${card.durationDays} nights`,
    travellers: card.travelers,
    currency: card.currency,
    budget:
      card.budgetDelta === undefined
        ? "open"
        : Math.round(card.estimatedTotal + card.budgetDelta),
    flight: `${flight.airline}, ${flight.routeSummary}, ${flight.price.amount} ${card.currency} (${basis(flight)})`,
    hotel: `${stay.name}, ${stay.price.amount} ${card.currency} for the stay (${basis(stay)})`,
    flightAndHotel: `${getTripCost(card).total} ${card.currency}`,
    withThingsToDo: `${getFullTotal(card)} ${card.currency}`,
    plan: card.dayByDay.map(({ day, title, summary }) => ({ day, title, summary })),
  });
}

const describeHotels = (hotels: StaySummary[]) =>
  hotels.map((hotel, index) => ({
    number: index + 1,
    name: hotel.name,
    ...(hotel.rating ? { rating: `${hotel.rating}/${hotel.ratingOutOf ?? 5}` } : {}),
    where: hotel.neighborhood,
    priceForStay: `${hotel.price.amount} ${hotel.price.currency}`,
    perNight: `${hotel.nightlyRate} ${hotel.price.currency}`,
    seller: hotel.seller,
    notes: hotel.badges,
  }));

const listed = (card: ItineraryCard): StaySummary[] =>
  (card.stayOptions ?? []).filter((stay) => stay.price.basis !== "estimate");

async function lookUpHotels(
  card: ItineraryCard,
  wish: z.infer<typeof HotelWishSchema>,
  /** Stays in the list even if others are rated better. */
  wantedName?: string
): Promise<StaySummary[]> {
  const search = {
    city: card.destinationCity,
    country: card.destinationCountry,
    iata: card.destinationIata,
    area: destinationByIata(card.destinationIata)?.stayArea,
    checkIn: card.resolvedStartDate,
    checkOut: card.resolvedEndDate,
    nights: card.durationDays,
    travelers: card.travelers,
    currency: card.currency,
    ...(wish.maxNightlyPrice ? { maxNightlyPrice: wish.maxNightlyPrice } : {}),
  };
  const checkedAt = new Date().toISOString();
  return (await searchTrivago(search, wish))
    .sort(
      (a, b) =>
        Number(b.name === wantedName) - Number(a.name === wantedName) ||
        (b.rating ?? 0) - (a.rating ?? 0)
    )
    .slice(0, MAX_STAY_OPTIONS)
    .map((offer) => ({
      ...liveStayToSummary(
        offer,
        card.durationDays,
        card.resolvedStartDate,
        card.resolvedEndDate,
        card.currency,
        checkedAt
      ),
      bookingLinks: buildStayBookingLinks({
        city: card.destinationCity,
        country: card.destinationCountry,
        checkIn: card.resolvedStartDate,
        checkOut: card.resolvedEndDate,
        travelers: card.travelers,
        currency: card.currency,
        stayName: offer.name,
        directUrl: offer.directListingUrl,
      }),
    }));
}

async function lookUpNonstop(card: ItineraryCard): Promise<FlightSummary | null> {
  const { originIata } = card.flight;
  const offer = await findKiwiFlight(
    {
      tripType: "round-trip",
      legs: [
        {
          originIata,
          destinationIata: card.destinationIata,
          date: card.resolvedStartDate,
        },
        {
          originIata: card.destinationIata,
          destinationIata: originIata,
          date: card.resolvedEndDate,
        },
      ],
      travelers: card.travelers,
      currency: card.currency,
    },
    { nonstopOnly: true, throwsOnSilence: true }
  );
  if (!offer?.bookingUrl) return null;
  return {
    airline: offer.airline,
    routeSummary: `${originIata} → ${card.destinationIata} · Nonstop`,
    stops: 0,
    durationText: offer.durationText,
    originIata,
    destinationIata: card.destinationIata,
    departureDate: card.resolvedStartDate,
    returnDate: card.resolvedEndDate,
    ...(offer.departureTime ? { departureTime: offer.departureTime } : {}),
    ...(offer.arrivalTime ? { arrivalTime: offer.arrivalTime } : {}),
    isLivePrice: true,
    price: livePrice({
      amount: offer.price,
      currency: card.currency,
      sourceLabel: "Kiwi.com",
      checkedAt: new Date().toISOString(),
      sourceUrl: offer.bookingUrl,
    }),
    bookingLinks: buildFlightBookingLinks({
      originIata,
      destinationIata: card.destinationIata,
      startDate: card.resolvedStartDate,
      endDate: card.resolvedEndDate,
      travelers: card.travelers,
      currency: card.currency,
      directUrl: offer.bookingUrl,
    }),
  };
}

/** A plan for the new length. Things to do on days that are gone are gone, too. */
export function withPlan(card: ItineraryCard, days: DayPlan[] | null): ItineraryCard {
  const lastDay = card.durationDays + 1;
  const plan = (days ?? card.dayByDay)
    .filter(({ day }) => day <= lastDay)
    .map((entry) =>
      entry.lastDay && entry.lastDay > lastDay ? { ...entry, lastDay } : entry
    );
  if (plan.length === 0) return card;
  const activities = card.activities.filter(({ day }) => day <= lastDay);
  return withNewTotals({ ...card, dayByDay: plan, activities }, card);
}

const HOTEL_WORDS = /hotel|hostel|airbnb|apartment|stay|accommodation|unterkunft|wohnung/i;
const MORE_WORDS =
  /more|other|another|better|cheap|compar|search|find|closer|near|alternativ|mehr|ander|besser|günstig|billig|vergleich|such|näher/i;

/** Some models answer from the short list although the traveller asked for others. */
export const asksForOtherHotels = (text: string): boolean =>
  HOTEL_WORDS.test(text) && MORE_WORDS.test(text);

/** Hotels to show when the model looked some up and then forgot to name them. */
const HOTELS_TO_SHOW = 4;

const WORDING = `You help with one planned trip in the travel app Drift. Drift has just changed the trip as the traveller asked in the last message. Tell the traveller in one to three friendly sentences what the trip is now. Answer in the language of the traveller, with JSON only: {"reply":string}

- Use only the facts below, and write every price with its currency.
- If the facts differ from what was asked for or from what you said before, say so plainly.`;

/**
 * Says what a change of dates has led to. The first answer cannot know that, because
 * prices and hotels for the new dates are looked up after it.
 */
async function describeChange(
  card: ItineraryCard,
  missingHotel: string | undefined,
  params: { turns: ChatTurn[]; keys: UserApiKeys; provider?: AIProviderChoice }
): Promise<string> {
  const missing = missingHotel
    ? `Drift found no price for "${missingHotel}" on these dates, so the trip now has "${card.stay.name}" instead. Say this.`
    : "";
  const answer = await askModel({
    ...params,
    system: [WORDING, `The trip now: ${describeTrip(card)}`, missing].filter(Boolean).join("\n\n"),
    schema: z.object({ reply: z.string().trim().min(1) }),
  }).catch(() => null);
  if (answer) return answer.reply;
  return missingHotel
    ? `The dates are changed. Drift found no price for ${missingHotel} on them, so ${card.stay.name} is chosen for now.`
    : "The dates are changed.";
}

/** Answers one message about a trip and changes the trip if that was asked for. */
export async function chatAboutTrip(params: {
  card: ItineraryCard;
  turns: ChatTurn[];
  keys: UserApiKeys;
  provider?: AIProviderChoice;
}): Promise<TripChatResult> {
  const { card, turns, keys, provider } = params;
  let hotels = listed(card);
  let nonstop: FlightSummary | null | undefined;
  /** Searches that nobody answered. That says nothing about what exists. */
  const silent: string[] = [];

  let isLookedUp = false;
  const ask = () =>
    askModel({
      keys,
      provider,
      system: [
        SYSTEM,
        `The trip: ${describeTrip(card)}`,
        `Hotel list: ${JSON.stringify(describeHotels(hotels))}`,
        nonstop === undefined
          ? "Nonstop flight: not looked up yet"
          : nonstop
            ? `Nonstop flight: ${nonstop.airline}, ${nonstop.price.amount} ${card.currency}`
            : "Nonstop flight: none found for these dates",
        silent.length > 0
          ? `Did not answer just now: ${silent.join(" and ")}. Tell the traveller that Drift could not check this and to ask again in a minute. Never say that there is none.`
          : "",
        isLookedUp
          ? 'Drift has just searched for the last message. The lists above are the result. Give the final answer now: name what was found, use "showHotels" for hotels to compare, set "takeNonstopFlight" if the traveller wants a nonstop flight and one was found, say so if nothing was found, and do not set "lookUp".'
          : "",
      ].join("\n\n"),
      turns,
      schema: TripAnswerSchema,
    });

  let answer = await ask();
  const question = turns.at(-1)?.text ?? "";
  const lookUp =
    answer.lookUp?.hotels || answer.lookUp?.nonstopFlight
      ? answer.lookUp
      : !answer.change?.hotel && !answer.change?.nights && asksForOtherHotels(question)
        ? { hotels: {} }
        : null;
  if (lookUp) {
    /** The result, or undefined if the other side did not answer. */
    const orSilent = async <T>(what: string, search: Promise<T>): Promise<T | undefined> => {
      try {
        return await search;
      } catch (error) {
        if (!(error instanceof OpenServerError)) throw error;
        silent.push(what);
        return undefined;
      }
    };
    const [foundHotels = [], foundFlight] = await Promise.all([
      lookUp.hotels ? orSilent("the hotel search", lookUpHotels(card, lookUp.hotels)) : hotels,
      lookUp.nonstopFlight
        ? orSilent("the search for nonstop flights", lookUpNonstop(card))
        : undefined,
    ]);
    hotels = [
      ...foundHotels,
      ...hotels.filter(({ name }) => !foundHotels.some((hotel) => hotel.name === name)),
    ];
    nonstop = foundFlight;
    isLookedUp = true;
    answer = await ask();
    if (foundHotels.length > 0 && lookUp.hotels && !answer.showHotels?.length && !answer.change?.hotel) {
      answer.showHotels = hotels.slice(0, HOTELS_TO_SHOW).map((_, index) => index + 1);
    }
  }

  const hotelAt = (number: number | null | undefined) =>
    number ? hotels[number - 1] : undefined;
  const { change } = answer;
  let next = card;
  let hasNewDates = false;
  let missingHotel: string | undefined;
  if (change?.startDate || change?.nights) {
    const start = change.startDate ?? card.resolvedStartDate;
    const nights = change.nights ?? card.durationDays;
    if (Date.parse(start) > Date.now()) {
      hasNewDates = true;
      const wanted =
        hotelAt(change.hotel)?.name ?? (card.stay.comfortLevel ? undefined : card.stay.name);
      const checked = await checkPrices(card, keys, {
        ...briefOf(card),
        startDate: start,
        endDate: new Date(Date.parse(start) + nights * MS_PER_DAY)
          .toISOString()
          .slice(0, 10),
        flexibleDays: nights,
      });
      const same = wanted
        ? (listed(checked).find(({ name }) => name === wanted) ??
          (await lookUpHotels(checked, {}, wanted).catch(() => [])).find(
            ({ name }) => name === wanted
          ))
        : undefined;
      if (wanted && !same) missingHotel = wanted;
      next = same ? withPickedHotel(checked, same) : checked;
      next = withPlan(next, null);
    }
  } else if (hotelAt(change?.hotel)) {
    next = withPickedHotel(next, hotelAt(change?.hotel)!);
  }
  if (change?.takeNonstopFlight && nonstop) {
    next = withNewTotals({ ...next, flight: nonstop }, next);
  }
  if (change?.days?.length) {
    next = withPlan(
      next,
      change.days.map((day) => ({ ...day, activityIds: [] }))
    );
  }

  const reply = hasNewDates
    ? await describeChange(next, missingHotel, { turns, keys, provider })
    : answer.reply.trim();
  return {
    reply: reply || "I could not find an answer to that.",
    ...(next !== card ? { card: next } : {}),
    hotels: (answer.showHotels ?? []).flatMap((number) => hotelAt(number) ?? []),
  };
}


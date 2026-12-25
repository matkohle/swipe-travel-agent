import type { DiscoverFilter } from "@/lib/demo/offlineData";
import type { ItineraryCard, LearnedTasteProfile, TripBrief } from "@/types/travel";
import { describeNights, showPrice } from "@/components/cardHelpers";

export type DiscoverLook = "photos" | "map";

export const DISCOVER_FILTERS: Array<{ id: DiscoverFilter; label: string }> = [
  { id: "for-you", label: "For you" },
  { id: "weekend", label: "Weekend" },
  { id: "beach", label: "Beach" },
  { id: "city", label: "City" },
  { id: "food", label: "Food" },
  { id: "nature", label: "Nature" },
  { id: "under-budget", label: "Under budget" },
  { id: "culture", label: "Culture" },
  { id: "party", label: "Nightlife" },
  { id: "relaxing", label: "Relaxing" },
  { id: "hidden-gems", label: "Hidden gems" },
];

/** What the feed is made from, besides the filter. */
export interface FeedInputs {
  brief: TripBrief;
  tasteProfile: LearnedTasteProfile;
  excludeDestinations: string[];
  excludeCountries: string[];
  seed: number;
}

/** What people can do with a trip, whatever shows it. */
export interface TripActions {
  isSaved: (card: ItineraryCard) => boolean;
  onOpen: (card: ItineraryCard, withChat?: boolean) => void;
  onSave: (card: ItineraryCard) => void;
  onDismiss: (card: ItineraryCard) => void;
}

/** "Nonstop ~€148" or "Flight ~€148" */
export const describeFare = ({ flight }: ItineraryCard): string =>
  `${flight.stops === 0 ? "Nonstop" : "Flight"} ${showPrice(flight.price)}`;

/** "4 nights ~€236" */
export const describeStayFare = ({ stay }: ItineraryCard): string =>
  `${describeNights(stay.nights)} ${showPrice(stay.price)}`;

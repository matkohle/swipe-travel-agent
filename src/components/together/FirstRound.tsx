"use client";

import React, { useEffect, useState } from "react";
import { resolveTripDates } from "@/lib/booking/links";
import { formatDateRange } from "@/components/cardHelpers";
import { DepartureQuestion } from "@/components/together/DepartureQuestion";
import { useSheetFocus } from "@/components/useSheetFocus";
import { SendLink } from "@/components/together/SendLink";
import { CloseButton, StepHeading, TogetherScreen } from "@/components/together/TogetherScreen";
import { TogetherRound } from "@/components/together/TogetherRound";
import { MIN_PLACES, type SharedRound } from "@/lib/together/link";
import {
  newRound,
  pickRoundPlaces,
  sharedPlaces,
  togetherBrief,
  type Departure,
  type SharedPlace,
} from "@/lib/together/places";
import type { ItineraryCard, LearnedTasteProfile, TripBrief } from "@/types/travel";

interface FirstRoundProps {
  brief: TripBrief;
  /** False before the start flow, when `brief` is only a default. */
  hasSearch: boolean;
  savedTrips: ItineraryCard[];
  taste: LearnedTasteProfile;
  excludeCountries: string[];
  onClose: () => void;
  /** To choose other dates. Without a search this is the start of Drift. */
  onChangeSearch: () => void;
}

interface Deck {
  brief: TripBrief;
  places: SharedPlace[];
  isSavedLeftOut: boolean;
}

/** The person who starts: ten places, then a link to send. Lies over Drift. */
export function FirstRound({
  brief,
  hasSearch,
  savedTrips,
  taste,
  excludeCountries,
  onClose,
  onChangeSearch,
}: FirstRoundProps) {
  const buildDeck = (departure: Departure | null): Deck => {
    // Someone without a search of their own gets the default dates, but no city.
    const search = togetherBrief(hasSearch ? brief : {}, departure);
    const { places, isSavedLeftOut } = pickRoundPlaces({
      brief: search,
      savedTrips,
      taste,
      excludeCountries,
    });
    return { brief: search, places: sharedPlaces(places, search), isSavedLeftOut };
  };
  const [deck, setDeck] = useState<Deck | null>(() =>
    hasSearch
      ? buildDeck({ city: brief.originCity, iata: brief.originIata, currency: brief.currency })
      : null
  );
  /** Someone with a search first sees what this is and what it uses. */
  const [hasStarted, setHasStarted] = useState(false);
  const [round, setRound] = useState<SharedRound | null>(null);

  // Each step inside takes the focus itself, so there is no first element here.
  useSheetFocus();

  // Once the link is there, Escape closes. Before that it would throw answers away.
  useEffect(() => {
    if (!round) return;
    const handleKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, round]);

  const dates = resolveTripDates(deck?.brief ?? togetherBrief(hasSearch ? brief : {}, null));
  const close = <CloseButton onClose={onClose} />;
  const isTooFew = deck !== null && deck.places.length < MIN_PLACES;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Swipe together"
      className="fixed inset-0 z-40 overflow-y-auto"
      style={{ background: "var(--bg-grouped)" }}
    >
      {round ? (
        <TogetherScreen onLogo={onClose} aside={close}>
          <div className="max-w-[480px] space-y-4">
            <StepHeading>Now send it to your friend.</StepHeading>
            <p className="t-body">
              They swipe the same {round.places.length} places and see where you both want
              to go. When they are done, they can send you the result as a link.
            </p>
            <SendLink
              round={round}
              label="Send the link"
              message="Swipe these places, then see where we both want to go."
            />
            {deck?.isSavedLeftOut && (
              <p className="t-footnote t-secondary">
                A link can only carry Drift’s built-in places, so some of your saved trips
                are not in it.
              </p>
            )}
            <button type="button" onClick={onClose} className="apple-btn apple-btn--tinted w-full">
              Done
            </button>
          </div>
        </TogetherScreen>
      ) : deck && !isTooFew && hasStarted ? (
        <TogetherRound
          places={deck.places}
          onClose={onClose}
          onDone={(answers) =>
            setRound(
              newRound(
                deck.places.map((place) => place.card.destinationIata),
                deck.brief,
                answers
              )
            )
          }
        />
      ) : (
        <TogetherScreen onLogo={onClose} aside={close}>
          <div className="space-y-4">
            <StepHeading>Swipe together</StepHeading>
            {isTooFew ? (
              <p className="t-body max-w-[40ch]">
                This search leaves too few places. Turn off Only new places or change the
                search.
              </p>
            ) : (
              <>
                <p className="t-body max-w-[40ch]">
                  Say yes or no to ten places, then send your friend a link. You both see
                  where you want to go.
                </p>
                <div>
                  <p className="t-subhead font-semibold">
                    {deck && `From ${deck.brief.originCity}, `}
                    {formatDateRange(dates.startDate, dates.endDate)}. Prices are for 2 people.
                  </p>
                  <button
                    type="button"
                    onClick={onChangeSearch}
                    className="min-h-[44px] t-subhead font-semibold underline underline-offset-4 cursor-pointer"
                  >
                    Choose other dates
                  </button>
                </div>
                {deck ? (
                  <div className="max-w-[480px] space-y-3">
                    {brief.totalBudget !== undefined && (
                      <p className="t-footnote">Your budget is not used here, and not in the link.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setHasStarted(true)}
                      className="apple-btn apple-btn--prominent w-full"
                    >
                      Start swiping
                    </button>
                  </div>
                ) : (
                  <DepartureQuestion
                    initial={null}
                    submitLabel="Start swiping"
                    skipLabel="Start without a city"
                    onSubmit={(departure) => {
                      setDeck(buildDeck(departure));
                      setHasStarted(true);
                    }}
                  />
                )}
              </>
            )}
          </div>
        </TogetherScreen>
      )}
    </div>
  );
}

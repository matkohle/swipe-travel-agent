"use client";

import React, { useEffect, useLayoutEffect, useState } from "react";
import { X } from "lucide-react";
import { DepartureQuestion } from "@/components/together/DepartureQuestion";
import { SendLink } from "@/components/together/SendLink";
import { StepHeading, TogetherScreen } from "@/components/together/TogetherScreen";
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
  const [round, setRound] = useState<SharedRound | null>(null);

  // Closing puts the focus back on the button that opened this.
  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement) {
        window.setTimeout(() => opener.isConnected && opener.focus());
      }
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // An open sheet or airport list takes Escape for itself.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"] [role="dialog"], [aria-expanded="true"]')) return;
      if (round) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, round]);

  const close = (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close Swipe together"
      className="-mr-2 flex h-[48px] w-[48px] shrink-0 items-center justify-center cursor-pointer"
    >
      <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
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
              to go. Their answer comes back to you as a link.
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
      ) : deck && !isTooFew ? (
        <div className="relative">
          <TogetherRound
            places={deck.places}
            onLogo={onClose}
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
        </div>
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
                <DepartureQuestion
                  initial={null}
                  submitLabel="Start swiping"
                  skipLabel="Start without a city"
                  onSubmit={(departure) => setDeck(buildDeck(departure))}
                />
              </>
            )}
          </div>
        </TogetherScreen>
      )}
    </div>
  );
}

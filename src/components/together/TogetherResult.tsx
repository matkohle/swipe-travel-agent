"use client";

import Link from "next/link";
import React, { useState } from "react";
import { PlaceName } from "@/components/PlaceName";
import { PlacePhoto } from "@/components/PlacePhoto";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { describeCardPrice, formatDateRange, getPriceRanges } from "@/components/cardHelpers";
import { DepartureQuestion } from "@/components/together/DepartureQuestion";
import { SendLink } from "@/components/together/SendLink";
import { StepHeading } from "@/components/together/TogetherScreen";
import { placeColor } from "@/lib/constants/images";
import { loadSavedTrips } from "@/lib/preferences/storage";
import { isKept, keepTrip, rememberStart } from "@/lib/together/device";
import { matchAnswers, type SharedRound } from "@/lib/together/link";
import type { Departure, SharedPlace } from "@/lib/together/places";
import type { ItineraryCard } from "@/types/travel";

const nameSize = (width: number) => (width > 500 ? 80 : 68);
const smallNameSize = () => 36;

interface TogetherResultProps {
  round: SharedRound & { second: boolean[] };
  /** The person who started, or the friend they sent it to. */
  viewer: "first" | "second";
  places: SharedPlace[];
  email: string | null;
  departure: Departure | null;
  onDeparture: (departure: Departure | null) => void;
}

function describeMatches(count: number): string {
  if (count === 0) return "No place you both liked.";
  return count === 1 ? "One place you both like." : `${count} places you both like.`;
}

export function TogetherResult({
  round,
  viewer,
  places,
  email,
  departure,
  onDeparture,
}: TogetherResultProps) {
  const [saved, setSaved] = useState(() => loadSavedTrips(email));
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState<SharedPlace | null>(null);
  /** "answered" sends the focus back to the button that asked. */
  const [cityQuestion, setCityQuestion] = useState<"closed" | "open" | "answered">("closed");

  const [mine, theirs] =
    viewer === "first" ? [round.first, round.second] : [round.second, round.first];
  const { both, onlyMine, onlyTheirs } = matchAnswers(places, mine, theirs);
  const { resolvedStartDate, resolvedEndDate } = places[0].card;

  const save = (card: ItineraryCard) => {
    const next = keepTrip(card, email);
    if (next) setSaved(next);
    setSaid(
      next
        ? `${card.destinationCity} is in your saved trips.`
        : "This browser does not let Drift save."
    );
  };

  /** Save, or the way to get there: a saved trip needs a flight. */
  const saveButton = (place: SharedPlace, card = place.card, className = "") => {
    if (isKept(card, saved)) {
      return (
        <button type="button" aria-disabled className={`apple-btn apple-btn--tinted ${className}`}>
          Saved
        </button>
      );
    }
    if (place.hasFlight) {
      return (
        <button
          type="button"
          onClick={() => save(card)}
          aria-label={`Save ${card.destinationCity}`}
          className={`apple-btn apple-btn--prominent ${className}`}
        >
          Save
        </button>
      );
    }
    if (departure) return null;
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(null);
          setCityQuestion("open");
        }}
        aria-label={`Add your city to save ${card.destinationCity}`}
        className={`apple-btn apple-btn--tinted ${className}`}
      >
        Add city
      </button>
    );
  };

  const priceLine = ({ card, noPrice }: SharedPlace) =>
    noPrice ?? getPriceRanges(card).exclRangeLabel;

  const others = [
    { title: "Only you liked", list: onlyMine },
    { title: "Only your friend liked", list: onlyTheirs },
  ].filter(({ list }) => list.length > 0);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <StepHeading>{describeMatches(both.length)}</StepHeading>
        {both.length === 0 && (
          <p className="t-body max-w-[46ch]">
            {others.length > 0
              ? "That happens. Here is what one of you liked, in case the other can be talked round."
              : "Neither of you said yes this time. Start Drift to look further."}
          </p>
        )}
        <p className="t-subhead">
          {formatDateRange(resolvedStartDate, resolvedEndDate)}.{" "}
          {departure
            ? `Estimates for 2 people from ${departure.city}.`
            : "No flight prices without your city."}
        </p>
        {cityQuestion === "open" ? (
          <DepartureQuestion
            initial={departure}
            submitLabel="Show prices"
            skipLabel="Show without prices"
            isInitiallyOpen
            onSubmit={(next) => {
              onDeparture(next);
              setCityQuestion("answered");
            }}
          />
        ) : (
          <button
            type="button"
            autoFocus={cityQuestion === "answered"}
            onClick={() => setCityQuestion("open")}
            className="min-h-[44px] t-subhead font-semibold underline cursor-pointer"
          >
            {departure ? "Change city" : "Add where you fly from"}
          </button>
        )}
      </div>

      <p role="status" className="visually-hidden">
        {said}
      </p>

      {both.length > 0 && (
        <ul aria-label="You both like" className="grid gap-4 min-[700px]:grid-cols-2">
          {both.map((place) => (
            <li
              key={place.card.id}
              className="place flex min-w-0 flex-col"
              style={{ "--place": placeColor(place.card) } as React.CSSProperties}
            >
              <PlacePhoto card={place.card} width={1280} className="aspect-[4/3] w-full" />
              <div className="px-4 pt-2">
                <PlaceName name={place.card.destinationCity} maxSize={nameSize} />
                <p className={`mt-1 tabular-nums ${place.noPrice ? "t-subhead" : "t-title-2"}`}>
                  {priceLine(place)}
                </p>
                {place.hasFlight && (
                  <p className="t-footnote t-secondary">{describeCardPrice(place.card)}</p>
                )}
              </div>
              <div className="mt-auto flex gap-2 p-4">
                <button
                  type="button"
                  onClick={() => setOpen(place)}
                  aria-label={`Details for ${place.card.destinationCity}`}
                  className="apple-btn apple-btn--outline flex-1"
                >
                  Details
                </button>
                {saveButton(place, place.card, "flex-1")}
              </div>
            </li>
          ))}
        </ul>
      )}

      {others.map(({ title, list }) => (
        <section key={title} aria-label={title} className="space-y-2">
          <h2 className="t-title-2">{title}</h2>
          <ul className="grid gap-2 min-[700px]:grid-cols-2">
            {list.map((place) => (
              <li
                key={place.card.id}
                className="place flex min-w-0 items-center gap-2 pr-2"
                style={{ "--place": placeColor(place.card) } as React.CSSProperties}
              >
                <button
                  type="button"
                  onClick={() => setOpen(place)}
                  aria-label={`Details for ${place.card.destinationCity}`}
                  className="min-w-0 flex-1 px-3 py-2 text-left cursor-pointer"
                >
                  <PlaceName as="span" name={place.card.destinationCity} maxSize={smallNameSize} />
                  <span className="block t-footnote tabular-nums">{priceLine(place)}</span>
                </button>
                {saveButton(place, place.card, "shrink-0")}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="max-w-[480px] space-y-2">
        {viewer === "second" && (
          <SendLink
            round={round}
            label="Send the result back"
            message="Here is where we both want to go."
          />
        )}
        <Link
          href="/"
          onClick={() =>
            rememberStart({
              startDate: resolvedStartDate,
              endDate: resolvedEndDate,
              tripKinds: round.kinds,
              origin: departure,
            })
          }
          className={`apple-btn w-full ${viewer === "second" ? "apple-btn--tinted" : "apple-btn--prominent"}`}
        >
          Start Drift with these dates
        </Link>
      </div>

      <ItineraryDetailSheet
        apiKeys={{}}
        canLookUpFares={false}
        card={open?.card ?? null}
        source="deck"
        hideFlight={open ? !open.hasFlight : false}
        onClose={() => setOpen(null)}
        footer={(chosen) => (
          <>
            <button type="button" onClick={() => setOpen(null)} className="apple-btn apple-btn--outline flex-1">
              Close
            </button>
            {open && saveButton(open, chosen, "flex-1")}
          </>
        )}
      />
    </div>
  );
}

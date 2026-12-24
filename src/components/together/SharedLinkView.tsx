"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { formatDateRange } from "@/components/cardHelpers";
import { DriftLogo } from "@/components/DriftLogo";
import { DepartureQuestion } from "@/components/together/DepartureQuestion";
import { TogetherResult } from "@/components/together/TogetherResult";
import { TogetherRound } from "@/components/together/TogetherRound";
import { StepHeading, TogetherScreen } from "@/components/together/TogetherScreen";
import { findVisitor, isSentFromHere, type Visitor } from "@/lib/together/device";
import { decodeRound, roundDates, type SharedRound } from "@/lib/together/link";
import {
  newRound,
  sharedPlaces,
  togetherBrief,
  type Departure,
} from "@/lib/together/places";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** Null on the server, which never gets to see what is after the "#". */
const useFragment = () =>
  useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => null
  );

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Loading Drift">
      <DriftLogo size="sm" />
    </div>
  );
}

export function SharedLinkView() {
  const fragment = useFragment();
  const round = useMemo(() => (fragment === null ? null : decodeRound(fragment)), [fragment]);
  const [visitor, setVisitor] = useState<Visitor | null>(null);

  useEffect(() => {
    let isMounted = true;
    void findVisitor().then((found) => isMounted && setVisitor(found));
    return () => {
      isMounted = false;
    };
  }, []);

  if (fragment === null) return <Loading />;
  if (!round) {
    return (
      <TogetherScreen>
        <div className="max-w-[480px] space-y-4">
          <StepHeading>This link does not work.</StepHeading>
          <p className="t-body">
            It may have been cut short on the way. Ask your friend to send it again.
          </p>
          <Link href="/" className="apple-btn apple-btn--prominent w-full">
            Start Drift
          </Link>
        </div>
      </TogetherScreen>
    );
  }
  if (!visitor) return <Loading />;
  // Another link in the same tab starts over.
  return <Shared key={fragment} round={round} visitor={visitor} />;
}

function Shared({ round, visitor }: { round: SharedRound; visitor: Visitor }) {
  const own = visitor.brief;
  const ownDeparture: Departure | null = own && {
    city: own.originCity,
    iata: own.originIata,
    currency: own.currency,
  };
  // The friend says where they start before swiping. The first person has said it before.
  const [departure, setDeparture] = useState(round.second ? ownDeparture : null);
  const [hasStarted, setHasStarted] = useState(false);
  const [second, setSecond] = useState(round.second);
  const [viewer] = useState<"first" | "second">(() =>
    round.second && !isSentFromHere(round) ? "first" : "second"
  );

  const { dates, isRenewed } = useMemo(() => roundDates(round, DEFAULT_TRIP_BRIEF), [round]);
  const brief = useMemo(
    () => togetherBrief({ ...dates, tripKinds: round.kinds }, departure),
    [dates, departure, round.kinds]
  );
  // The kinds of trip were the first person's wish, so no card says "you asked for" it.
  const places = useMemo(
    () => sharedPlaces(round.places, { ...brief, tripKinds: [] }),
    [round.places, brief]
  );

  if (second) {
    return (
      <TogetherScreen>
        <TogetherResult
          round={{ ...newRound(round.places, brief, round.first), second }}
          viewer={viewer}
          places={places}
          email={visitor.email}
          departure={departure}
          onDeparture={setDeparture}
        />
      </TogetherScreen>
    );
  }

  if (hasStarted) return <TogetherRound places={places} onDone={setSecond} />;

  const { resolvedStartDate, resolvedEndDate, stay } = places[0].card;
  return (
    <TogetherScreen>
      <div className="max-w-[480px] space-y-4">
        <StepHeading>Swipe together</StepHeading>
        <p className="t-body">
          A friend picked from these {places.length === 10 ? "ten" : places.length} places.
          Swipe yours, then see where you both want to go.
        </p>
        <p className="t-subhead font-semibold">
          {formatDateRange(resolvedStartDate, resolvedEndDate)}, {stay.nights}{" "}
          {stay.nights === 1 ? "night" : "nights"}
        </p>
        {isRenewed && (
          <p className="t-footnote">The dates in the link have passed, so these are new ones.</p>
        )}
        <DepartureQuestion
          initial={ownDeparture}
          submitLabel="Start swiping"
          skipLabel="Start without a city"
          onSubmit={(chosen) => {
            setDeparture(chosen);
            setHasStarted(true);
          }}
        />
      </div>
    </TogetherScreen>
  );
}

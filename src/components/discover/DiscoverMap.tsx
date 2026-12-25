"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { ArrowUp, Images, MessageCircle } from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import { describePeople, formatTripDates, getTripPrice } from "@/components/cardHelpers";
import {
  DISCOVER_FILTERS,
  describeFare,
  describeStayFare,
  type FeedInputs,
  type TripActions,
} from "@/components/discover/shared";
import { WorldMap, type MapPin } from "@/components/map/WorldMap";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { cardPhoto, photoAtWidth } from "@/lib/constants/images";
import { generateDiscoverFeed, type DiscoverFilter } from "@/lib/demo/offlineData";
import { amountAt, nearestShare, shareOf } from "@/lib/map/view";
import { greatCircleKm } from "@/lib/search/geo";
import { formatMoney, type ItineraryCard } from "@/types/travel";

/** So many places decide what the map shows first. The others are a zoom away. */
const PLACES_IN_VIEW = 14;
/** On a phone fewer of them, so that the pins have room. */
const SHARE_IN_VIEW = { wide: 0.75, phone: 0.55 };
const SLIDER_STEPS = 200;
const INSET = {
  wide: { top: 220, right: 460, bottom: 70, left: 110 },
  phone: { top: 215, right: 84, bottom: 225, left: 84 },
};

const isAffordable = (card: ItineraryCard, budget: number) =>
  getTripPrice(card).amount <= budget;

/** Every place on a map, with what it costs from home. */
export function DiscoverMap({
  isWide,
  activeFilter,
  inputs,
  withChanges,
  actions,
  isSearchInterrupted,
  onContinueSearch,
  onSelectFilter,
  onShowPhotos,
  onOpenBriefEditor,
}: {
  isWide: boolean;
  activeFilter: DiscoverFilter;
  inputs: FeedInputs;
  withChanges: (card: ItineraryCard) => ItineraryCard;
  actions: TripActions;
  isSearchInterrupted: boolean;
  onContinueSearch: () => void;
  onSelectFilter: (filter: DiscoverFilter) => void;
  onShowPhotos: () => void;
  onOpenBriefEditor: () => void;
}) {
  const { brief } = inputs;
  /** Only for looking around. The budget of the search stays what it is. */
  const [triedBudget, setTriedBudget] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const [low, high] = useMemo(() => {
    const prices = generateDiscoverFeed({ ...inputs, brief: { ...brief, totalBudget: undefined } })
      .map((card) => getTripPrice(card).amount);
    const floor = Math.max(50, Math.floor((Math.min(...prices) * 0.7) / 10) * 10);
    return [floor, Math.max(floor * 2, Math.ceil(Math.max(...prices) / 100) * 100)];
  }, [brief, inputs]);
  const budget = triedBudget ?? brief.totalBudget ?? high;
  const shownBudget = useDeferredValue(budget);

  const cards = useMemo(
    () =>
      generateDiscoverFeed({
        ...inputs,
        brief: { ...brief, totalBudget: shownBudget },
        filter: activeFilter,
      }).map(withChanges),
    [activeFilter, brief, inputs, shownBudget, withChanges]
  );
  const affordable = cards.filter((card) => isAffordable(card, shownBudget));
  const home = AIRPORT_COORDINATES[brief.originIata];
  const pins: MapPin[] = [...affordable, ...cards.filter((card) => !affordable.includes(card))]
    .flatMap((card) => {
      const at = AIRPORT_COORDINATES[card.destinationIata];
      if (!at) return [];
      const { url, credit } = cardPhoto(card);
      return [
        {
          id: card.id,
          at,
          name: card.destinationCity,
          note: getTripPrice(card).label,
          photo: { url: photoAtWidth(url, 500), focus: credit?.focus },
          isFaded: !isAffordable(card, shownBudget),
        },
      ];
    });

  // Moving the slider must not move the map, so the budget of the search decides.
  const inView = useMemo(() => {
    const budgetAtFirst = brief.totalBudget ?? Infinity;
    const all = generateDiscoverFeed({ ...inputs, filter: activeFilter });
    const near = all.filter((card) => isAffordable(card, budgetAtFirst));
    const places = (near.length > 2 ? near : all).slice(0, PLACES_IN_VIEW).flatMap((card) => {
      const at = AIRPORT_COORDINATES[card.destinationIata];
      return at ? [{ id: card.id, at, km: home ? greatCircleKm(home, at) : 0 }] : [];
    });
    return nearestShare(places, isWide ? SHARE_IN_VIEW.wide : SHARE_IN_VIEW.phone);
  }, [activeFilter, brief.totalBudget, home, inputs, isWide]);
  const focus = useMemo(
    () => [...(home ? [home] : []), ...inView.map(({ at }) => at)],
    [home, inView]
  );

  const active =
    cards.find(({ id }) => id === activeId) ??
    affordable.find((card) => inView.some(({ id }) => id === card.id)) ??
    affordable[0] ??
    cards[0];

  const target = active && AIRPORT_COORDINATES[active.destinationIata];
  const routes = useMemo(
    () => (home && target ? [{ way: [home, target] }] : []),
    [home, target]
  );

  const budgetText =
    budget >= high ? "Any budget" : formatMoney(Math.round(budget), brief.currency);
  const placesText = `${affordable.length} ${affordable.length === 1 ? "place" : "places"}`;
  const slider = (
    <input
      type="range"
      min={0}
      max={SLIDER_STEPS}
      value={Math.round(shareOf(budget, low, high) * SLIDER_STEPS)}
      onChange={(event) =>
        setTriedBudget(amountAt(Number(event.target.value) / SLIDER_STEPS, low, high))
      }
      aria-label="Budget for flight and hotel"
      aria-valuetext={`${budgetText}, ${placesText}`}
      className="amount-slider"
      style={{ "--share": `${shareOf(budget, low, high) * 100}%` } as React.CSSProperties}
    />
  );
  const interrupted = isSearchInterrupted && (
    <div
      className="flex items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5 shadow-lg"
      style={{ background: "var(--bg-cell)" }}
    >
      <p className="t-subhead">Your last search did not finish</p>
      <button
        type="button"
        onClick={onContinueSearch}
        className="apple-btn apple-btn--ink text-[0.9375rem]"
        style={{ padding: "0 18px" }}
      >
        Continue
      </button>
    </div>
  );
  const map = (
    <WorldMap
      label={`Map of ${cards.length} places from ${brief.originCity}`}
      ends={home ? [{ at: home, name: brief.originCity }] : []}
      pins={pins}
      routes={routes}
      activeId={active?.id}
      onSelect={setActiveId}
      focus={focus}
      inset={isWide ? INSET.wide : INSET.phone}
      isMovable
      className="absolute inset-0"
      controlsClassName={isWide ? "bottom-7 left-10" : "hidden"}
    />
  );

  if (!isWide) {
    return (
      <section
        aria-label="Discover trips on a map"
        className="relative h-[calc(100dvh-63px-env(safe-area-inset-bottom))] overflow-hidden min-[900px]:h-dvh"
      >
        <h1 className="visually-hidden">Discover</h1>
        {map}
        <div
          className="absolute inset-x-3.5 z-10 rounded-[24px] px-5 pb-2 pt-4 shadow-xl min-[900px]:!top-[92px] min-[900px]:right-auto min-[900px]:w-[400px]"
          style={{
            top: "calc(env(safe-area-inset-top) + 12px)",
            background: "var(--bg-cell)",
            color: "var(--label)",
          }}
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="t-title-3 tabular-nums">
              {budgetText}{" "}
              <span className="t-subhead !font-medium t-secondary" style={{ letterSpacing: 0 }}>
                for {describePeople(brief.travelers)}
              </span>
            </p>
            <p className="t-subhead t-secondary tabular-nums">{placesText}</p>
          </div>
          {slider}
        </div>
        <div className="pointer-events-none absolute inset-x-3.5 bottom-3.5 z-10 flex flex-col items-end gap-3 *:pointer-events-auto min-[900px]:right-auto min-[900px]:w-[400px]">
          {interrupted}
          <button
            type="button"
            onClick={onShowPhotos}
            className="apple-btn apple-btn--ink shadow-lg"
          >
            <Images className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
            Photos
          </button>
          {active && (
            <button
              type="button"
              onClick={() => actions.onOpen(active)}
              className="flex w-full items-center gap-4 rounded-[24px] p-2.5 text-left shadow-xl cursor-pointer"
              style={{ background: "var(--bg-cell)", color: "var(--label)" }}
            >
              <PlacePhoto
                card={active}
                width={500}
                className="h-[116px] w-[116px] shrink-0 rounded-[16px]"
              />
              <span className="min-w-0 tabular-nums">
                <span className="block t-title-3 truncate">{active.destinationCity}</span>
                <span className="block t-footnote t-secondary">
                  {formatTripDates(active.resolvedStartDate, active.resolvedEndDate)}
                </span>
                <span className="block t-footnote t-secondary">
                  {describeFare(active)}, {describeStayFare(active)}
                </span>
                <span className="mt-1.5 block t-title-3">{getTripPrice(active).label}</span>
              </span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Discover trips on a map" className="relative h-dvh min-h-[660px] overflow-hidden">
      <h1 className="visually-hidden">Discover</h1>
      {map}
      <div
        role="group"
        aria-label="Kinds of trips"
        className="scroll-row absolute left-10 right-[432px] top-[92px] z-10 flex gap-2 rounded-full"
      >
        {DISCOVER_FILTERS.map(({ id, label }) => {
          const isActive = id === activeFilter;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                setActiveId(null);
                onSelectFilter(id);
              }}
              className="min-h-11 shrink-0 rounded-full px-4 text-[0.9375rem] font-bold cursor-pointer"
              style={{
                fontFamily: "var(--font-head)",
                background: isActive ? "var(--ink)" : "var(--bg-cell)",
                color: isActive ? "var(--on-ink)" : "var(--label)",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="absolute bottom-7 right-10 top-[92px] z-10 flex w-[360px] flex-col justify-between gap-5">
        <div className="glass-panel shrink-0 rounded-[28px] px-[22px] pb-5 pt-4 shadow-xl">
          <p className="flex items-baseline gap-2.5 tabular-nums">
            <span className="t-large-title">{budgetText}</span>
            <span className="t-subhead t-secondary">
              for {describePeople(brief.travelers)}, {placesText}
            </span>
          </p>
          {slider}
          <button
            type="button"
            onClick={onOpenBriefEditor}
            aria-label="Change dates, people or city"
            className="mt-1 flex w-full flex-wrap gap-2 text-left cursor-pointer"
          >
            {[
              brief.timeframeMode === "exact" && brief.startDate && brief.endDate
                ? formatTripDates(brief.startDate, brief.endDate)
                : `${brief.flexibleDays} days`,
              ...(brief.timeframeMode === "exact" ? [] : [brief.flexibleWindow]),
              describePeople(brief.travelers),
            ].map((text) => (
              <span
                key={text}
                className="inline-flex min-h-[38px] items-center rounded-full px-3.5 t-subhead font-medium"
                style={{ boxShadow: "inset 0 0 0 1px var(--separator)" }}
              >
                {text}
              </span>
            ))}
          </button>
        </div>

        {active && (
          <article
            aria-label={active.destinationCity}
            className="glass-panel flex min-h-0 flex-col overflow-hidden rounded-[28px] shadow-xl"
          >
            <div className="min-h-[90px] max-h-[270px] flex-1 basis-[270px] overflow-hidden">
              <PlacePhoto card={active} width={1280} className="h-full w-full" />
            </div>
            <div className="shrink-0 px-[22px] pb-[22px] pt-4 tabular-nums">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="t-title-1 truncate">{active.destinationCity}</h2>
                <p className="t-title-1">{getTripPrice(active).label}</p>
              </div>
              <p className="mt-1.5 t-subhead t-secondary">
                {formatTripDates(active.resolvedStartDate, active.resolvedEndDate)}
                <br />
                {describeFare(active)}, {describeStayFare(active)}
              </p>
              <button
                type="button"
                onClick={() => actions.onOpen(active)}
                className="apple-btn apple-btn--ink mt-4 min-h-[50px] w-full"
              >
                See the trip
              </button>
              <button
                type="button"
                onClick={() => actions.onOpen(active, true)}
                className="mt-2.5 flex h-[50px] w-full items-center gap-2.5 rounded-full pl-5 pr-[5px] text-left t-body t-secondary cursor-pointer"
                style={{ background: "var(--fill-2)" }}
              >
                <MessageCircle className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
                <span className="flex-1">Change this trip</span>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ background: "var(--ink)", color: "var(--on-ink)" }}
                >
                  <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
                </span>
              </button>
            </div>
          </article>
        )}
      </div>

      {interrupted && (
        <div className="absolute bottom-7 left-1/2 z-10 -translate-x-[calc(50%+200px)]">
          {interrupted}
        </div>
      )}
    </section>
  );
}

"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BedDouble, CalendarDays, Heart, Plane, Shuffle, Users, X } from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import { describePeople, formatTripDates, getTripPrice } from "@/components/cardHelpers";
import {
  DISCOVER_FILTERS,
  describeFare,
  describeStayFare,
  type TripActions,
} from "@/components/discover/shared";
import { cardPhoto, photoAtWidth } from "@/lib/constants/images";
import type { DiscoverFilter } from "@/lib/demo/offlineData";
import type { ItineraryCard } from "@/types/travel";

/** Width of a letter of the place's name, as a share of its height. */
const LETTER = 0.57;

/** As large as the window allows, on one line. */
const nameSize = (name: string) =>
  `min(8.25rem, 18dvh, ${(100 / (LETTER * Math.max(5, name.length))).toFixed(1)}cqw)`;

const ROUND =
  "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white/70 bg-black/20 transition-transform active:scale-95 cursor-pointer disabled:cursor-default";

/** One trip fills the window, with its chat. The others wait in a row below. */
export function DiscoverPhoto({
  cards,
  activeFilter,
  hasMore,
  actions,
  onSelectFilter,
  onShuffle,
  onLoadMore,
  renderChat,
}: {
  /** At least one. */
  cards: ItineraryCard[];
  activeFilter: DiscoverFilter;
  hasMore: boolean;
  actions: TripActions;
  onSelectFilter: (filter: DiscoverFilter) => void;
  onShuffle: () => void;
  onLoadMore: () => void;
  renderChat: (card: ItineraryCard) => React.ReactNode;
}) {
  const isStill = Boolean(useReducedMotion());
  const [activeId, setActiveId] = useState<string | null>(null);
  const card = cards.find(({ id }) => id === activeId) ?? cards[0];
  const others = cards.filter(({ id }) => id !== card.id);
  const price = getTripPrice(card);
  const isSaved = actions.isSaved(card);
  const photo = cardPhoto(card);

  const dismiss = () => {
    const next = cards[cards.indexOf(card) + 1] ?? cards[0];
    setActiveId(next.id === card.id ? null : next.id);
    actions.onDismiss(card);
  };

  return (
    <section
      aria-label="Discover trips"
      className="night relative h-dvh min-h-[660px] overflow-hidden"
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={card.destinationIata}
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundColor: card.heroAccentColor,
            // The small photo is there at once, the large one follows.
            backgroundImage: `url("${photoAtWidth(photo.url, 500)}")`,
          }}
          initial={isStill ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: isStill ? 0 : 0.999, transition: { duration: isStill ? 0 : 0.6 } }}
          transition={{ duration: 0.6 }}
        >
          <PlacePhoto card={card} width={1920} className="h-full w-full" />
        </motion.div>
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(10,13,20,0.62) 0, rgba(10,13,20,0) 190px), linear-gradient(to top, rgba(10,13,20,0.93) 0, rgba(10,13,20,0.66) 34%, rgba(10,13,20,0) 74%), linear-gradient(to right, rgba(10,13,20,0.5) 0, rgba(10,13,20,0) 58%)",
        }}
      />

      <div className="absolute inset-x-10 bottom-7 top-[96px] flex items-end gap-9">
        <div className="@container flex min-w-0 flex-1 flex-col justify-end">
          <h1
            className="t-place whitespace-nowrap pb-[0.08em]"
            style={{ fontSize: nameSize(card.destinationCity) }}
          >
            {card.destinationCity}
          </h1>
          <p className="mt-3 max-w-[46ch] text-[1.3125rem] leading-snug">{card.tagline}</p>
          <ul className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 t-body tabular-nums">
            {[
              {
                icon: CalendarDays,
                text: formatTripDates(card.resolvedStartDate, card.resolvedEndDate),
              },
              { icon: Plane, text: describeFare(card) },
              { icon: BedDouble, text: describeStayFare(card) },
              { icon: Users, text: describePeople(card.travelers) },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => actions.onOpen(card)}
              className="apple-btn min-h-14 bg-white px-7 text-[#15181f] tabular-nums"
            >
              See the trip for {price.label}
            </button>
            <button
              type="button"
              disabled={isSaved}
              onClick={() => actions.onSave(card)}
              aria-label={isSaved ? `${card.destinationCity} is saved` : `Save ${card.destinationCity}`}
              className={ROUND}
              style={
                isSaved ? { background: "var(--accent-fill)", borderColor: "var(--accent-fill)" } : {}
              }
            >
              <Heart
                className={`h-6 w-6 ${isSaved ? "fill-current" : ""}`}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label={`Hide ${card.destinationCity} from Discover`}
              className={ROUND}
            >
              <X className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            </button>
            {price.label.startsWith("~") && (
              <p className="max-w-[30ch] pl-1 t-footnote" style={{ color: "var(--label-2)" }}>
                Estimate. Drift looks up the real prices when you open the trip.
              </p>
            )}
          </div>

          <div className="mt-7 flex items-center gap-2">
            <div
              role="group"
              aria-label="Kinds of trips"
              className="scroll-row flex min-w-0 gap-2 rounded-full"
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
                    className="min-h-11 shrink-0 rounded-full border-[1.5px] px-4 text-[0.9375rem] font-bold cursor-pointer"
                    style={{
                      fontFamily: "var(--font-head)",
                      ...(isActive
                        ? { background: "#ffffff", color: "#15181f", borderColor: "#ffffff" }
                        : { background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.5)" }),
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveId(null);
                onShuffle();
              }}
              aria-label="Shuffle the trips"
              title="Shuffle"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer"
            >
              <Shuffle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <ul className="scroll-row mt-3 flex gap-3.5 pb-1" aria-label="More trips">
            {others.map((other) => (
              <li key={other.id} className="w-[172px] shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => setActiveId(other.id)}
                  className="group block w-full text-left cursor-pointer"
                >
                  <span className="block h-[104px] overflow-hidden rounded-[16px]">
                    <PlacePhoto
                      card={other}
                      width={500}
                      className="h-full w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                    />
                  </span>
                  <span
                    className="mt-1.5 flex justify-between gap-2 text-[0.9375rem] font-bold tabular-nums"
                    style={{ fontFamily: "var(--font-head)" }}
                  >
                    <span className="truncate">{other.destinationCity}</span>
                    <span>{getTripPrice(other).label}</span>
                  </span>
                </button>
              </li>
            ))}
            {hasMore && (
              <li className="w-[120px] shrink-0 snap-start">
                <button
                  type="button"
                  onClick={onLoadMore}
                  className="h-[104px] w-full rounded-[16px] border-[1.5px] border-white/50 bg-black/20 t-subhead font-bold cursor-pointer"
                >
                  Show more
                </button>
              </li>
            )}
          </ul>
        </div>

        <aside
          aria-label={`Chat about ${card.destinationCity}`}
          className="flex max-h-full w-[396px] shrink-0 flex-col overflow-hidden rounded-[28px] shadow-2xl"
        >
          {renderChat(card)}
        </aside>
      </div>
    </section>
  );
}

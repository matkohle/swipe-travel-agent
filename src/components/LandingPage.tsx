"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { MapPin, MessageCircle, Plane, Route } from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";
import { GoogleSignIn, type GoogleSignInProps } from "@/components/GoogleSignIn";
import { PhotoStage } from "@/components/PhotoStage";
import { PlacePhoto } from "@/components/PlacePhoto";
import { QuickLook } from "@/components/QuickLook";
import { getTripPrice } from "@/components/cardHelpers";
import { useIsWide } from "@/lib/browser/useIsWide";
import { generateDiscoverFeed } from "@/lib/demo/offlineData";
import type { ItineraryCard, TripBrief } from "@/types/travel";

const TRIPS = 7;

const PILLARS = [
  {
    icon: Plane,
    title: "Real flight and hotel prices",
    text: "Open a trip and Drift looks up flights on Kiwi.com and hotels on trivago, with links to book. Prices that nobody checked are marked as estimates.",
  },
  {
    icon: Route,
    title: "Turn a layover into a visit",
    text: "Have to fly from A to B anyway? Drift finds a city on the way where you can stay for a few days, and shows what it costs extra.",
  },
  {
    icon: MessageCircle,
    title: "Ask, change, compare",
    text: "Add your own Gemini or DeepSeek key to search everywhere and to talk about a trip: another hotel, fewer nights, a different plan.",
  },
];

/** A row of trips. The chosen one is the large photo of the page. */
function TripRow({
  cards,
  activeId,
  onChoose,
}: {
  cards: ItineraryCard[];
  activeId: string;
  onChoose: (id: string) => void;
}) {
  return (
    <ul className="scroll-row flex gap-3.5 pb-1" aria-label="Trips in Drift">
      {cards.map((card) => (
        <li key={card.id} className="w-[150px] shrink-0 snap-start min-[1080px]:w-[172px]">
          <button
            type="button"
            aria-pressed={card.id === activeId}
            onClick={() => onChoose(card.id)}
            className="group block w-full text-left cursor-pointer"
          >
            <span className="relative block h-[150px] overflow-hidden rounded-[20px] min-[1080px]:h-[104px] min-[1080px]:rounded-[16px]">
              <PlacePhoto
                card={card}
                width={500}
                className="h-full w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
              />
              {card.id === activeId && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[inherit]"
                  style={{ boxShadow: "inset 0 0 0 3px var(--label)" }}
                />
              )}
            </span>
            <span
              className="mt-2 flex justify-between gap-2 text-[0.9375rem] font-bold tabular-nums"
              style={{ fontFamily: "var(--font-head)" }}
            >
              <span className="truncate">{card.destinationCity}</span>
              <span>{getTripPrice(card).label}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What people see before they sign in: the same photos as in Discover, from their airport. */
export function LandingPage({
  brief,
  ...signIn
}: GoogleSignInProps & {
  /** Starts at the airport near the visitor. */
  brief: TripBrief;
}) {
  const id = useId();
  const isCalm = Boolean(useReducedMotion());
  const isWide = useIsWide();
  const [origin, setOrigin] = useState({ city: brief.originCity, iata: brief.originIata });
  const [activeId, setActiveId] = useState<string | null>(null);
  const signInRef = useRef<HTMLDivElement>(null);
  const quickLookRef = useRef<HTMLDivElement>(null);
  const goTo = (target: React.RefObject<HTMLDivElement | null>) =>
    target.current?.scrollIntoView({ behavior: isCalm ? "auto" : "smooth", block: "center" });

  const cards = useMemo(
    () =>
      generateDiscoverFeed({
        brief: { ...brief, originCity: origin.city, originIata: origin.iata },
        filter: "for-you",
      }).slice(0, TRIPS),
    [brief, origin]
  );
  const active = cards.find((card) => card.id === activeId) ?? cards[0];

  const signInBox = (
    <div ref={signInRef}>
      <GoogleSignIn {...signIn} />
    </div>
  );
  const trips = (
    <section aria-labelledby={`${id}-trips`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={`${id}-trips`} className="t-title-2">
          Trips from {origin.city}
        </h2>
        <button
          type="button"
          onClick={() => goTo(quickLookRef)}
          className="inline-flex min-h-[44px] items-center gap-1.5 t-subhead font-semibold cursor-pointer"
        >
          <MapPin className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Change airport
        </button>
      </div>
      {active && <TripRow cards={cards} activeId={active.id} onChoose={setActiveId} />}
      <p className="mt-2 t-footnote t-secondary">
        Estimates for {brief.travelers} people, flight and stay.
      </p>
    </section>
  );

  return (
    <div
      className="min-h-dvh w-full"
      style={{ backgroundColor: "var(--bg-grouped)", color: "var(--label)" }}
    >
      <section
        aria-label="Welcome to Drift"
        className="relative flex min-h-[56dvh] flex-col justify-between overflow-hidden min-[1080px]:min-h-[max(100dvh,720px)]"
      >
        {active && <PhotoStage card={active} />}
        <header
          className="on-photo relative z-10 flex items-center justify-between gap-3 px-4 min-[1080px]:px-10"
          style={{ paddingTop: "max(14px, env(safe-area-inset-top))" }}
        >
          <DriftLogo size="sm" />
          <button
            type="button"
            onClick={() => goTo(signInRef)}
            className="apple-btn bg-white px-5 text-[#15181f]"
            style={{ borderRadius: 999 }}
          >
            Sign in
          </button>
        </header>

        <div className="relative z-10 flex items-end gap-9 px-4 pb-6 pt-16 min-[1080px]:px-10 min-[1080px]:pb-7">
          <div className="on-photo min-w-0 flex-1">
            <h1 className="t-place pb-[0.08em] text-[clamp(3.25rem,min(8.6vw,17dvh),8.25rem)]">
              Travel, distilled.
            </h1>
            <p className="mt-3 max-w-[46ch] text-[1.125rem] leading-snug min-[1080px]:text-[1.3125rem]">
              Swipe through trips that fit your budget. Then check the real prices and book.
            </p>
            {isWide && <div className="mt-7">{trips}</div>}
          </div>
          {isWide && (
            <aside aria-label="Sign in" className="w-[396px] shrink-0">
              {signInBox}
            </aside>
          )}
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1272px] px-4 pb-12 min-[1080px]:px-10">
        {!isWide && (
          <>
            <div className="mt-5">{signInBox}</div>
            <div className="mt-7">{trips}</div>
          </>
        )}

        <div ref={quickLookRef}>
          <QuickLook
            brief={brief}
            origin={origin}
            onOrigin={(airport) => {
              setOrigin(airport);
              setActiveId(null);
            }}
            onSignIn={() => goTo(signInRef)}
          />
        </div>

        <section
          aria-label="What Drift does"
          className="mt-14 grid grid-cols-1 gap-4 sm:mt-16 md:grid-cols-3"
        >
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="space-y-2.5 rounded-[28px] p-6"
              style={{ background: "var(--bg-cell)", border: "1px solid var(--separator)" }}
            >
              <Icon className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
              <h2 className="t-title-3">{title}</h2>
              <p className="t-subhead t-secondary leading-relaxed">{text}</p>
            </div>
          ))}
        </section>

        <footer className="mt-12 flex flex-wrap items-center justify-end gap-4 px-1 t-footnote t-secondary">
          <a className="underline" href="/privacy">
            Privacy
          </a>
          <a className="underline" href="/terms">
            Terms
          </a>
          <a className="underline" href="/photos">
            Photo credits
          </a>
        </footer>
      </main>
    </div>
  );
}

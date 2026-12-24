"use client";

import React, { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Compass, MessageCircle, Plane, Route } from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";
import { GoogleSignIn, type GoogleSignInProps } from "@/components/GoogleSignIn";
import { PlacePhoto } from "@/components/PlacePhoto";
import { QuickLook } from "@/components/QuickLook";
import { buildPlaceCards } from "@/lib/demo/offlineData";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";

const SHOWCASE = buildPlaceCards(["LIS", "KIX", "CPT"], DEFAULT_TRIP_BRIEF).map(
  (card, index) => ({ card, tilt: [-4.5, 0, 4.5][index] })
);

const PILLARS = [
  {
    icon: Plane,
    color: "var(--accent-text)",
    title: "Real flight and hotel prices",
    text: "Open a trip and Drift looks up flights on Kiwi.com and hotels on trivago, with links to book. Prices that nobody checked are marked as estimates.",
  },
  {
    icon: Route,
    color: "var(--green-text)",
    title: "Turn a layover into a visit",
    text: "Have to fly from A to B anyway? Drift finds a city on the way where you can stay for a few days, and shows what it costs extra.",
  },
  {
    icon: MessageCircle,
    color: "var(--orange-text)",
    title: "Ask, change, compare",
    text: "Add your own Gemini or DeepSeek key to search everywhere and to talk about a trip: another hotel, fewer nights, a different plan.",
  },
];

/** What people see before they sign in. */
export function LandingPage(signIn: GoogleSignInProps) {
  const isCalm = Boolean(useReducedMotion());
  const [chosen, setChosen] = useState(1);
  const signInRef = useRef<HTMLDivElement>(null);
  const goToSignIn = () =>
    signInRef.current?.scrollIntoView({
      behavior: isCalm ? "auto" : "smooth",
      block: "center",
    });

  return (
    <div
      className="hero-mesh min-h-dvh w-full"
      style={{ backgroundColor: "var(--bg-grouped)", color: "var(--label)" }}
    >
      <header
        className="sticky top-0 z-30 px-3"
        style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
      >
        <div className="glass-bar mx-auto flex min-h-[60px] w-full max-w-[1060px] min-[1280px]:max-w-[1240px] items-center justify-between gap-3 rounded-full py-2 pl-4 pr-2">
          <DriftLogo size="sm" />
          <button
            type="button"
            onClick={goToSignIn}
            className="apple-btn apple-btn--tinted"
            style={{ borderRadius: 999, padding: "0 16px", fontSize: "0.9375rem" }}
          >
            Sign In
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1060px] min-[1280px]:max-w-[1272px] px-4 pb-12">
        <section className="pt-12 text-center sm:pt-16">
          <h1
            className="mx-auto max-w-[14ch] font-bold tracking-tight"
            style={{ fontSize: "clamp(2.75rem, 9vw, 4.75rem)", lineHeight: 1.02 }}
          >
            Travel, distilled.
          </h1>
          <p className="mx-auto mt-4 max-w-[44ch] t-title-3 font-normal t-secondary">
            Swipe through trips that fit your budget. Then check the real prices and book.
          </p>
          <div ref={signInRef} className="mx-auto mt-8 max-w-[460px] text-left">
            <GoogleSignIn {...signIn} />
          </div>
        </section>

        <section aria-label="Places in Drift" className="mt-14 sm:mt-16">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-center md:gap-0 md:px-4">
            {SHOWCASE.map(({ card, tilt }, index) => {
              const isChosen = chosen === index;
              return (
                <motion.div
                  key={card.id}
                  onHoverStart={() => setChosen(index)}
                  initial={false}
                  animate={
                    isCalm
                      ? {}
                      : {
                          y: isChosen ? -8 : 6,
                          scale: isChosen ? 1.03 : 0.96,
                          rotate: isChosen ? 0 : tilt,
                        }
                  }
                  transition={{ type: "spring", stiffness: 240, damping: 22 }}
                  className={`apple-card relative overflow-hidden ${
                    isChosen ? "z-20 shadow-xl" : "z-10 shadow-sm"
                  } ${index === 0 ? "md:-mr-4" : index === 2 ? "md:-ml-4" : ""}`}
                >
                  <div className="relative aspect-[16/10]">
                    <PlacePhoto card={card} width={1280} className="h-full w-full" />
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-28"
                      style={{
                        background:
                          "linear-gradient(to top, rgba(0,0,0,0.84) 0%, rgba(0,0,0,0.44) 56%, transparent 100%)",
                      }}
                    />
                    <div className="absolute inset-x-3.5 bottom-3 text-white">
                      <p className="t-title-3 font-bold">{card.destinationCity}</p>
                      <p className="t-caption-1 text-white/90">{card.destinationCountry}</p>
                    </div>
                  </div>
                  <p className="p-3.5 t-footnote font-medium">{card.tagline}</p>
                </motion.div>
              );
            })}
          </div>
        </section>

        <QuickLook onSignIn={goToSignIn} />

        <section
          aria-label="What Drift does"
          className="mt-14 grid grid-cols-1 gap-4 sm:mt-16 md:grid-cols-3"
        >
          {PILLARS.map(({ icon: Icon, color, title, text }) => (
            <div key={title} className="apple-card space-y-2.5 p-5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-[12px]"
                style={{ background: "var(--fill-2)", color }}
              >
                <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </div>
              <h2 className="t-headline">{title}</h2>
              <p className="t-subhead t-secondary leading-relaxed">{text}</p>
            </div>
          ))}
        </section>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 px-1 t-caption-1 t-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Drift
          </span>
          <span className="flex gap-4">
            <a className="underline" href="/privacy">
              Privacy
            </a>
            <a className="underline" href="/photos">
              Photo credits
            </a>
          </span>
        </footer>
      </main>
    </div>
  );
}

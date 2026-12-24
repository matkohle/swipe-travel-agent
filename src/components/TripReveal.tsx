"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cardPhoto, photoAtWidth } from "@/lib/constants/images";
import {
  formatDateRange,
  getActivitiesTotal,
  getBudgetStatus,
  hasEstimates,
  showPrice,
} from "@/components/cardHelpers";
import { useSheetFocus } from "@/components/useSheetFocus";
import { formatMoney, type ItineraryCard } from "@/types/travel";

const SLIDE_MS = 3800;

export interface RevealSlide {
  eyebrow: string;
  title: string;
  detail: string;
  /** Behind the text. Without one the slide has a plain colour. */
  photoUrl?: string;
}

export function slidesOfTrip(card: ItineraryCard): RevealSlide[] {
  const { flight, stay } = card;
  const total = Math.round(
    flight.price.amount + stay.price.amount + getActivitiesTotal(card)
  );
  const people = card.travelers === 1 ? "1 traveler" : `${card.travelers} travelers`;
  const highlight = card.dayByDay.find((day) => day.activityIds.length > 0) ?? card.dayByDay[0];
  const slides: RevealSlide[] = [
    { eyebrow: "Your next trip is…", title: card.destinationCity, detail: card.destinationCountry },
    {
      eyebrow: "The mood",
      title: card.tagline,
      detail: `${formatDateRange(card.resolvedStartDate, card.resolvedEndDate)} · ${people}`,
    },
    {
      eyebrow: hasEstimates(card) ? "All in, about" : "All in, it costs",
      title: formatMoney(total, card.currency),
      detail: getBudgetStatus(card, total)?.label ?? "Flight, stay and things to do",
    },
    flight.price.basis === "estimate"
      ? {
          eyebrow: "You fly",
          title: `${flight.originIata} → ${flight.destinationIata}`,
          detail: `${showPrice(flight.price)}, ${flight.durationText}`,
        }
      : {
          eyebrow: "You fly with",
          title: flight.airline,
          detail: `${flight.originIata} → ${flight.destinationIata} · ${showPrice(flight.price)}`,
        },
    {
      eyebrow: "You stay at",
      title: stay.name,
      detail: `${showPrice(stay.price)} for ${stay.nights} ${stay.nights === 1 ? "night" : "nights"}`,
    },
    { eyebrow: `Day ${highlight.day}`, title: highlight.title, detail: highlight.summary },
  ];
  return slides.map((slide) => ({ ...slide, photoUrl: cardPhoto(card).url }));
}

/** Something told in a few full-screen slides. Tap right or left to move, or let it play. */
export function Reveal({
  label,
  slides,
  lastButton = "See the full plan",
  onClose,
}: {
  label: string;
  slides: RevealSlide[];
  lastButton?: string;
  onClose: () => void;
}) {
  const isCalm = Boolean(useReducedMotion());
  const [index, setIndex] = useState(0);
  const isLast = index === slides.length - 1;
  const slide = slides[index];
  const closeRef = useSheetFocus<HTMLButtonElement>();

  useEffect(() => {
    if (isLast || isCalm) return;
    const timer = window.setTimeout(() => setIndex((i) => i + 1), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [index, isCalm, isLast]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") setIndex((i) => Math.min(i + 1, slides.length - 1));
      else if (event.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [onClose, slides.length]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[70] overflow-hidden text-white"
      style={{ background: "#000000" }}
    >
      <AnimatePresence>
        <motion.div
          key={slide.photoUrl ?? "plain"}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isCalm ? 0 : 0.6 }}
          style={{ background: "linear-gradient(150deg, #0a84ff, #0b2a5b)" }}
        >
          {slide.photoUrl && (
            <motion.img
              src={photoAtWidth(slide.photoUrl, 1280)}
              alt=""
              onError={(event) => {
                // The size may not exist. The original always does.
                const image = event.currentTarget;
                if (slide.photoUrl && image.src !== slide.photoUrl) image.src = slide.photoUrl;
                else image.style.visibility = "hidden";
              }}
              draggable={false}
              className="h-full w-full object-cover"
              initial={false}
              animate={isCalm ? {} : { scale: 1 + (index % 6) * 0.05 }}
              transition={{ duration: SLIDE_MS / 1000, ease: "linear" }}
            />
          )}
        </motion.div>
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.42) 55%, rgba(0,0,0,0.5) 100%)",
        }}
      />

      <button
        type="button"
        aria-label="Back"
        tabIndex={-1}
        onClick={() => setIndex((i) => Math.max(i - 1, 0))}
        className="absolute inset-y-0 left-0 w-1/3 cursor-pointer"
      />
      <button
        type="button"
        aria-label="Next"
        onClick={() => setIndex((i) => Math.min(i + 1, slides.length - 1))}
        className="absolute inset-y-0 right-0 w-2/3 cursor-pointer"
      />

      <div
        className="pointer-events-none absolute inset-x-0 top-0 px-4"
        style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}
      >
        <div className="flex gap-1.5" aria-hidden="true">
          {slides.map((_, i) => (
            <span
              key={i}
              className="h-[3px] flex-1 overflow-hidden rounded-full"
              style={{ background: "rgba(255,255,255,0.35)" }}
            >
              <motion.span
                key={`${i}-${i === index}`}
                className="block h-full rounded-full bg-white"
                initial={{ width: i < index || (i === index && isCalm) ? "100%" : "0%" }}
                animate={{ width: i <= index ? "100%" : "0%" }}
                transition={{
                  duration: i === index && !isCalm && !isLast ? SLIDE_MS / 1000 : 0,
                  ease: "linear",
                }}
              />
            </span>
          ))}
        </div>
        <div className="mt-2 flex justify-end">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="glass--clear pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            aria-live="polite"
            initial={isCalm ? { opacity: 0 } : { opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            exit={isCalm ? { opacity: 0 } : { opacity: 0, y: -18 }}
            transition={{ duration: isCalm ? 0.15 : 0.45, ease: [0.32, 0.72, 0, 1] }}
            className="max-w-[760px] space-y-3"
          >
            <p className="t-subhead font-semibold uppercase tracking-[0.14em] text-white/85">
              {slide.eyebrow}
            </p>
            <p
              className="font-bold tracking-tight"
              style={{
                fontSize: slide.title.length > 24 ? "clamp(1.75rem, 6vw, 3rem)" : "clamp(2.75rem, 11vw, 6rem)",
                lineHeight: 1.05,
              }}
            >
              {slide.title}
            </p>
            <p className="mx-auto max-w-[46ch] t-title-3 font-medium text-white/90">
              {slide.detail}
            </p>
            {isLast && (
              <button
                type="button"
                onClick={onClose}
                className="pointer-events-auto apple-btn mt-4"
                style={{ background: "#ffffff", color: "#000000" }}
              >
                {lastButton}
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function TripReveal({ card, onClose }: { card: ItineraryCard; onClose: () => void }) {
  return (
    <Reveal
      label={`${card.destinationCity}, your trip in a few pictures`}
      slides={slidesOfTrip(card)}
      onClose={onClose}
    />
  );
}

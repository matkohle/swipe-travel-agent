"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PlacePhoto } from "@/components/PlacePhoto";
import { cardPhoto, photoAtWidth } from "@/lib/constants/images";
import type { ItineraryCard } from "@/types/travel";

/** The photo of a place behind everything, darker where white text lies on it. */
export function PhotoStage({ card }: { card: ItineraryCard }) {
  const isStill = Boolean(useReducedMotion());
  return (
    <>
      <AnimatePresence initial={false}>
        <motion.div
          key={card.destinationIata}
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundColor: card.heroAccentColor,
            // The small photo is there at once, the large one follows.
            backgroundImage: `url("${photoAtWidth(cardPhoto(card).url, 500)}")`,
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
    </>
  );
}

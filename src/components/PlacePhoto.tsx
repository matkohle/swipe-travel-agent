"use client";

import React, { useState } from "react";
import { photoAtWidth, type PhotoWidth } from "@/lib/constants/images";
import type { ItineraryCard } from "@/types/travel";

/** A trip's photo at a sensible size. Without a photo or a network it says so. */
export function PlacePhoto({
  card,
  width,
  className = "",
}: {
  card: ItineraryCard;
  width: PhotoWidth;
  className?: string;
}) {
  const [failures, setFailures] = useState(0);
  const sources = card.heroImageUrl.startsWith("data:")
    ? []
    : [photoAtWidth(card.heroImageUrl, width), card.heroImageUrl];
  const source = [...new Set(sources)][failures];

  if (!source) {
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        style={{
          background: "color-mix(in oklab, var(--place-fill), var(--label) 16%)",
        }}
      >
        <span className="t-footnote">No photo right now</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- needs onError to fall back
    <img
      src={source}
      alt={card.heroImageAlt}
      onError={() => setFailures((count) => count + 1)}
      draggable={false}
      className={`object-cover ${className}`}
    />
  );
}

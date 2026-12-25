"use client";

import React, { useState } from "react";
import { cardPhoto, photoAtWidth, type PhotoWidth } from "@/lib/constants/images";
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
  const { url, alt, credit } = cardPhoto(card);
  const sources = url.startsWith("data:") ? [] : [photoAtWidth(url, width), url];
  const source = [...new Set(sources)][failures];

  if (!source) {
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        style={{
          background: "#3a3a3c", color: "#ffffff",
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
      alt={alt}
      onError={() => setFailures((count) => count + 1)}
      draggable={false}
      className={`object-cover ${className}`}
      style={{
        objectPosition: `50% ${credit?.focus ?? 50}%`,
        // Seen until the photo is there.
        backgroundColor: card.heroAccentColor,
      }}
    />
  );
}

/** Author and licence of a catalogue photo, as its licence asks. */
export function PhotoCredit({ card }: { card: ItineraryCard }) {
  const { credit } = cardPhoto(card);
  if (!credit) return null;
  return (
    <p className="t-caption-1 t-secondary break-words pt-1">
      Photo:{" "}
      <a className="underline" href={credit.page} target="_blank" rel="noopener noreferrer">
        {credit.author}, Wikimedia Commons
      </a>
      ,{" "}
      <a className="underline" href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">
        {credit.license}
      </a>
    </p>
  );
}

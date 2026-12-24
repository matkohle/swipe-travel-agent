"use client";

import React from "react";
import { ChevronRight } from "lucide-react";
import { PlacePhoto } from "@/components/PlacePhoto";
import { describeCardPrice, getPriceRanges, showPrice } from "@/components/cardHelpers";
import type { ItineraryCard } from "@/types/travel";

/** The front of a trip in Swipe together: as tall as the screen allows. */
export function TripCard({
  card,
  reason,
  stayOnly,
  onOpenDetails,
}: {
  card: ItineraryCard;
  reason: string;
  /** Says why the flight is missing. The price is then the stay alone. */
  stayOnly?: string;
  onOpenDetails: () => void;
}) {
  return (
    <article
      aria-label={`${card.destinationCity}, ${card.destinationCountry}`}
      className="apple-card mx-auto flex h-full w-full max-w-[540px] select-none flex-col overflow-hidden shadow-sm"
    >
      <div className="relative min-h-0 flex-1 cursor-pointer" onClick={onOpenDetails}>
        <PlacePhoto card={card} width={1280} className="h-full w-full" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-36"
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.46) 58%, transparent 100%)",
          }}
        />
        <div className="absolute inset-x-4 bottom-3.5 text-white">
          <h2 className="t-title-1 leading-tight tracking-tight">
            {card.destinationCity}{" "}
            <span className="t-subhead font-medium text-white/90">{card.destinationCountry}</span>
          </h2>
          <p className="mt-0.5 t-subhead text-white/90 line-clamp-1">{card.tagline}</p>
        </div>
      </div>
      <div className="shrink-0 space-y-1 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="t-title-2 font-bold tabular-nums">
              {stayOnly ? showPrice(card.stay.price) : getPriceRanges(card).exclRangeLabel}
            </p>
            <p className="t-caption-1 t-secondary">{stayOnly ?? describeCardPrice(card)}</p>
          </div>
          <button
            type="button"
            onClick={onOpenDetails}
            aria-label={`Details for ${card.destinationCity}`}
            className="-mr-2 -mt-1 inline-flex min-h-[44px] shrink-0 items-center gap-1 px-2 t-footnote font-semibold cursor-pointer"
            style={{ color: "var(--accent-text)" }}
          >
            Details
            <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
        <p className="t-subhead line-clamp-2">{reason}</p>
      </div>
    </article>
  );
}

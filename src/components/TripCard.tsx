"use client";

import React from "react";
import { ArrowUp } from "lucide-react";
import { PlaceName } from "@/components/PlaceName";
import { PlacePhoto } from "@/components/PlacePhoto";
import { formatPrice } from "@/lib/pricing/price";
import { describeCardPrice, formatStart, getPriceRanges } from "@/components/cardHelpers";
import { placeColor } from "@/lib/constants/images";
import type { ItineraryCard } from "@/types/travel";

const nameSize = (width: number) => (width > 700 ? 148 : 84);

/** The front of a trip: photo, place, one price range, one reason. */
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
      className="place flex h-full w-full flex-col select-none"
      style={{ "--place": placeColor(card) } as React.CSSProperties}
    >
      <div className="min-h-0 flex-1 cursor-pointer" onClick={onOpenDetails}>
        <PlacePhoto card={card} width={1280} className="h-full w-full" />
      </div>

      <div className="shrink-0 px-4 pt-2 min-[900px]:px-6 min-[900px]:pt-3">
        <PlaceName name={card.destinationCity} maxSize={nameSize} />
        <div className="mt-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="t-title-2 tabular-nums">
              {stayOnly ? formatPrice(card.stay.price) : getPriceRanges(card).exclRangeLabel}
            </p>
            <p className="t-footnote t-secondary">{stayOnly ?? `${describeCardPrice(card)} from ${formatStart(card.resolvedStartDate)}`}</p>
          </div>
          <button
            type="button"
            onClick={onOpenDetails}
            aria-label={`Details for ${card.destinationCity}`}
            className="-mr-2 flex min-h-[44px] shrink-0 items-center gap-1 px-2 t-subhead font-semibold cursor-pointer"
          >
            Details
            <ArrowUp className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1.5 min-h-[42px] t-subhead font-medium line-clamp-2">
          {reason}
        </p>
      </div>
    </article>
  );
}

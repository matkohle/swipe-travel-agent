"use client";

import React from "react";
import { ChevronRight } from "lucide-react";
import type { ItineraryCard } from "@/types/travel";
import { PlacePhoto } from "@/components/PlacePhoto";
import {
  describePeople,
  formatTripDates,
  getBudgetStatus,
  getLiveGroundingBadge,
  getTripPrice,
} from "@/components/cardHelpers";
import { describeFare, describeStayFare } from "@/components/discover/shared";

const BADGE = "rounded-full bg-black/45 px-3 py-1.5 t-caption-1 font-semibold backdrop-blur-sm";

/** One trip to say yes or no to: a large photo, and below it what it costs. */
export function ItineraryCardView({
  card,
  onOpenDetails,
  hasDetailsBeside = false,
}: {
  card: ItineraryCard;
  onOpenDetails: () => void;
  /** A panel next to the card says more, so the card can be short. */
  hasDetailsBeside?: boolean;
}) {
  const price = getTripPrice(card);
  const budgetStatus = getBudgetStatus(card, price.amount);
  return (
    <article
      className="select-none rounded-[30px]"
      style={{ background: "var(--bg)" }}
      aria-label={`${card.destinationCity}, ${card.destinationCountry}`}
    >
      <div
        onClick={onOpenDetails}
        className="relative h-[calc(100dvh-442px-env(safe-area-inset-bottom)-env(safe-area-inset-top))] min-h-[260px] max-h-[560px] w-full overflow-hidden rounded-[30px] text-white shadow-[0_10px_30px_rgba(21,24,31,0.18)] cursor-pointer min-[1080px]:h-[calc(100dvh-484px)] min-[1080px]:min-h-[300px]"
        style={{ background: card.heroAccentColor }}
      >
        <PlacePhoto card={card} width={1280} className="h-full w-full" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to top, rgba(10,13,20,0.88) 0, rgba(10,13,20,0.5) 30%, rgba(10,13,20,0) 62%)",
          }}
        />
        <div className="absolute inset-x-4 top-4 flex flex-wrap gap-2">
          <span className={BADGE}>{getLiveGroundingBadge(card).label}</span>
          {card.isWildcard && <span className={BADGE}>A surprise</span>}
        </div>
        <div className="absolute inset-x-6 bottom-5">
          <h2
            className="t-place"
            style={{ fontSize: card.destinationCity.length > 11 ? "2.25rem" : "3rem" }}
          >
            {card.destinationCity}
          </h2>
          <p className="mt-1.5 t-body">{card.tagline}</p>
        </div>
      </div>

      <div className="px-2 pt-4 tabular-nums">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0">
            <span className="t-title-1">{price.label}</span>{" "}
            <span className="t-subhead t-secondary">for {describePeople(card.travelers)}</span>
          </p>
          <button
            type="button"
            onClick={onOpenDetails}
            className="-my-2 -mr-1 inline-flex min-h-[44px] shrink-0 items-center gap-0.5 pl-3 t-subhead font-semibold cursor-pointer"
            style={{ color: "var(--accent-text)" }}
          >
            See the trip
            <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1 t-footnote t-secondary">
          {[
            formatTripDates(card.resolvedStartDate, card.resolvedEndDate),
            describeFare(card),
            describeStayFare(card),
          ].join(" · ")}
        </p>
        {budgetStatus && (
          <p
            className="mt-1 t-footnote font-semibold"
            style={{ color: budgetStatus.isOver ? "var(--orange-text)" : "var(--green-text)" }}
          >
            {budgetStatus.label}
          </p>
        )}
        {!hasDetailsBeside && (
          <p className="mt-1 t-footnote line-clamp-1">
            <b>Good to know:</b> <span className="t-secondary">{card.honestTradeOff}</span>
          </p>
        )}
      </div>
    </article>
  );
}

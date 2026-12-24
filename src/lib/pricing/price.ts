import {
  CURRENCY_RATES_FROM_EUR,
  formatMoney,
  type Currency,
  type Price,
} from "@/types/travel";

/** Estimates are rounded to 5 so they do not look more exact than they are. */
function roundEstimate(value: number): number {
  return value < 20 ? Math.round(value) : Math.round(value / 5) * 5;
}

/** Builds an estimate from a typical range in euros for one unit (person, room-night). */
export function estimateFromEur(params: {
  lowEur: number;
  highEur: number;
  currency: Currency;
  sourceLabel: string;
}): Price {
  const rate = CURRENCY_RATES_FROM_EUR[params.currency];
  const low = roundEstimate(params.lowEur * rate);
  const high = roundEstimate(params.highEur * rate);
  return {
    amount: Math.round((low + high) / 2),
    low,
    high,
    currency: params.currency,
    basis: "estimate",
    sourceLabel: params.sourceLabel,
  };
}

/** The price of several units, e.g. three travellers or two rooms for five nights. */
export function multiplyPrice(price: Price, quantity: number): Price {
  return {
    ...price,
    amount: price.amount * quantity,
    low: price.low * quantity,
    high: price.high * quantity,
  };
}

/** A price a travel data provider returned at `checkedAt`. */
export function livePrice(params: {
  amount: number;
  currency: Currency;
  sourceLabel: string;
  checkedAt: string;
  sourceUrl?: string;
}): Price {
  const { amount, currency, sourceLabel, checkedAt, sourceUrl } = params;
  return {
    amount,
    low: amount,
    high: amount,
    currency,
    basis: "live",
    sourceLabel,
    checkedAt,
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

export const AI_PRICE_LABEL = "AI estimate, not checked";
/** How far a figure written by an AI model may plausibly be off, in either direction. */
const AI_PRICE_SPREAD = 0.25;

/** A figure an AI model wrote. It is a guess, even when the model could search the web. */
export function aiPrice(amount: number, currency: Currency): Price {
  const rounded = Math.round(amount);
  return {
    amount: rounded,
    low: Math.min(rounded, roundEstimate(amount * (1 - AI_PRICE_SPREAD))),
    high: Math.max(rounded, roundEstimate(amount * (1 + AI_PRICE_SPREAD))),
    currency,
    basis: "estimate",
    sourceLabel: AI_PRICE_LABEL,
  };
}

export function formatPriceRange(
  low: number,
  high: number,
  currency: Currency
): string {
  return Math.round(high) > Math.round(low)
    ? `${formatMoney(low, currency)} – ${formatMoney(high, currency)}`
    : formatMoney(low, currency);
}

export function formatPrice(price: Price): string {
  return formatPriceRange(price.low, price.high, price.currency);
}

/** For things to do, which can cost nothing. */
export const formatThingPrice = (price: Price): string =>
  price.high === 0 ? "Free" : formatPrice(price);

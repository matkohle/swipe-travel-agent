import {
  destinationByIata,
  destinationByName,
  type Photo,
} from "@/data/destinations";
import type { RegionPreference } from "@/types/travel";

/** Colours of the catalogue photos that stand for a region. */
const colorOf = (iata: string) => destinationByIata(iata)!.photo.color;

const REGION_COLORS: Record<RegionPreference, string> = {
  anywhere: "#0071EC",
  europe: "#2F5E85",
  asia: "#335C7D",
  "north-america": "#2F4E73",
  "latin-america": "#A4553E",
  "middle-east-africa": "#B85D3B",
  oceania: "#1E6B99",
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Generates an editorial Apple-style SVG horizon backdrop encoded as a data URI
 * so hero photography never shows broken-image icons offline.
 */
export function generateDestinationFallbackSvg(
  city: string,
  country: string,
  accentHex = "#0071EC"
): string {
  const safeCity = escapeXml(city);
  const safeCountry = escapeXml(country.toUpperCase());
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : "#0071EC";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#101826"/>
      <stop offset="55%" stop-color="${safeAccent}"/>
      <stop offset="100%" stop-color="#1C2433"/>
    </linearGradient>
    <radialGradient id="glow" cx="75%" cy="28%" r="55%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  <rect width="1200" height="800" fill="url(#glow)"/>
  <path d="M0 570 Q 320 490 660 560 T 1200 520 L 1200 800 L 0 800 Z" fill="#0B111B" fill-opacity="0.34"/>
  <path d="M0 640 Q 420 580 820 640 T 1200 610 L 1200 800 L 0 800 Z" fill="#080D14" fill-opacity="0.52"/>
  <text x="72" y="130" fill="#ffffff" fill-opacity="0.65" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="24" font-weight="600" letter-spacing="4">${safeCountry}</text>
  <text x="72" y="198" fill="#ffffff" fill-opacity="0.92" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="64" font-weight="700" letter-spacing="-1">${safeCity}</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const TRUSTED_IMAGE_HOST_PATTERNS = [
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "a0.muscache.com",
  "lh3.googleusercontent.com",
  "lh4.googleusercontent.com",
  "lh5.googleusercontent.com",
  "lh6.googleusercontent.com",
  "cf.bstatic.com",
  "images.trvl-media.com",
];

export function isVerifiedDestinationImageUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerPath.endsWith(".svg") ||
      lowerPath.includes("flag_of_") ||
      lowerPath.includes("coat_of_arms") ||
      lowerPath.includes("locator")
    ) {
      return false;
    }
    return TRUSTED_IMAGE_HOST_PATTERNS.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}

export function resolveDestinationHeroImage(
  city: string,
  country: string,
  iata: string,
  region: RegionPreference,
  rawUrl?: string
): { url: string; fallbackUrl: string; accentColor: string } {
  const place = destinationByIata(iata) ?? destinationByName(city);
  const accentColor =
    place?.photo.color ?? REGION_COLORS[region] ?? REGION_COLORS.anywhere;
  const fallbackUrl = generateDestinationFallbackSvg(city, country, accentColor);

  // Never a photo of another city: an unknown place gets the drawn cover.
  const url = isVerifiedDestinationImageUrl(rawUrl)
    ? (rawUrl as string)
    : (place?.photo.url ?? fallbackUrl);
  return { url, fallbackUrl, accentColor };
}

/**
 * The photo to show for a trip. A catalogue place gets our credited photo in
 * place of any other Wikimedia photo, e.g. one saved by an earlier version.
 */
export function cardPhoto(card: {
  destinationCity: string;
  heroImageUrl: string;
  heroImageAlt: string;
}): { url: string; alt: string; credit?: Photo } {
  const photo = destinationByName(card.destinationCity)?.photo;
  if (photo && /^(data:|https:\/\/(upload|thumb)\.wikimedia\.org\/)/.test(card.heroImageUrl)) {
    return { url: photo.url, alt: photo.alt, credit: photo };
  }
  return { url: card.heroImageUrl, alt: card.heroImageAlt };
}

/** The colour a place brings to the screen, chosen from its photo. */
export function placeColor(card: {
  destinationIata: string;
  heroAccentColor: string;
}): string {
  // Looked up again because saved trips keep the colour of the day they were saved.
  return destinationByIata(card.destinationIata)?.photo.color ?? card.heroAccentColor;
}

/** One of the widths Wikimedia serves. The originals are 2 to 5 MB each. */
export type PhotoWidth = 500 | 1280 | 1920;

/** The same Wikimedia photo at a sensible size. Other addresses stay as they are. */
export function photoAtWidth(url: string, width: PhotoWidth): string {
  if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url)) return url;
  if (url.includes("/thumb/")) return url.replace(/\/\d+px-/, `/${width}px-`);
  return url.replace(
    /\/commons\/(\w\/\w{2})\/([^/]+)$/,
    `/commons/thumb/$1/$2/${width}px-$2`
  );
}

/** The room while no place is on screen. */
export const DEFAULT_ROOM_COLOR = colorOf("NCE");
/** One colour for each of the three questions at the start. */
export const START_COLORS = [colorOf("NCE"), colorOf("LIS"), colorOf("LJU")] as const;

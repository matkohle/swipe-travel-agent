import { isVerifiedDestinationImageUrl } from "@/lib/constants/images";

interface WikipediaSummaryImage {
  source?: string;
  width?: number;
  height?: number;
}

interface WikipediaSummaryPayload {
  type?: string;
  title?: string;
  description?: string;
  originalimage?: WikipediaSummaryImage;
  thumbnail?: WikipediaSummaryImage;
}

const WIKIPEDIA_TIMEOUT_MS = 4500;
const MAX_CACHE_ENTRIES = 500;
const cityPhotoCache = new Map<string, string | null>();

const REJECTED_IMAGE_PATTERNS = [
  "flag_of_",
  "coat_of_arms",
  "locator",
  "location_map",
  "map_of_",
  "_map.",
  "_map_",
  "seal_of_",
  "emblem_of_",
  "blank_map",
  "administrative",
  "portrait",
  "headshot",
  "collage",
];

function isAcceptableCityPhoto(image?: WikipediaSummaryImage): string | null {
  const source = image?.source?.trim();
  if (!source || !isVerifiedDestinationImageUrl(source)) {
    return null;
  }

  const lower = source.toLowerCase();
  if (
    lower.endsWith(".svg") ||
    lower.endsWith(".gif") ||
    lower.endsWith(".tif") ||
    lower.endsWith(".tiff") ||
    REJECTED_IMAGE_PATTERNS.some((pattern) => lower.includes(pattern))
  ) {
    return null;
  }

  if (
    typeof image?.width === "number" &&
    typeof image?.height === "number" &&
    image.width > 0 &&
    image.height > 0
  ) {
    // Reject tiny icons and extreme vertical portraits/banners
    if (image.width < 240 || image.height > image.width * 1.6) {
      return null;
    }
  }

  return source;
}

function setCachedPhoto(cacheKey: string, value: string | null): void {
  if (cityPhotoCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cityPhotoCache.keys().next().value;
    if (oldestKey !== undefined) {
      cityPhotoCache.delete(oldestKey);
    }
  }
  cityPhotoCache.set(cacheKey, value);
}

async function queryWikipediaSummaryPhoto(
  title: string
): Promise<{ url: string | null; transientError: boolean }> {
  const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    title
  )}`;

  try {
    const response = await fetch(endpoint, {
      headers: {
        "User-Agent": "DriftTravelApp/2.0",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(WIKIPEDIA_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        url: null,
        transientError: response.status >= 500 || response.status === 429,
      };
    }

    const payload = (await response.json()) as WikipediaSummaryPayload;
    if (payload.type === "disambiguation") {
      return { url: null, transientError: false };
    }

    const preferredUrl =
      isAcceptableCityPhoto(payload.originalimage) ??
      isAcceptableCityPhoto(payload.thumbnail);

    return { url: preferredUrl, transientError: false };
  } catch {
    return { url: null, transientError: true };
  }
}

/**
 * Fetches and caches a verified Wikimedia/Wikipedia photography URL for a destination city.
 */
export async function fetchVerifiedCityPhoto(
  city: string,
  country: string
): Promise<string | null> {
  const cleanCity = city.trim();
  const cleanCountry = country.trim();
  if (!cleanCity) return null;

  const cacheKey = `${cleanCity.toLowerCase()}|${cleanCountry.toLowerCase()}`;
  if (cityPhotoCache.has(cacheKey)) {
    return cityPhotoCache.get(cacheKey) ?? null;
  }

  const citySlug = cleanCity.replaceAll(/\s+/g, "_");
  const candidateTitles = [citySlug];
  if (cleanCountry) {
    const countrySlug = cleanCountry.replaceAll(/\s+/g, "_");
    candidateTitles.push(`${citySlug},_${countrySlug}`);
  }

  let hadTransientError = false;
  for (const title of candidateTitles) {
    const outcome = await queryWikipediaSummaryPhoto(title);
    if (outcome.url) {
      setCachedPhoto(cacheKey, outcome.url);
      return outcome.url;
    }
    if (outcome.transientError) {
      hadTransientError = true;
    }
  }

  if (!hadTransientError) {
    setCachedPhoto(cacheKey, null);
  }
  return null;
}

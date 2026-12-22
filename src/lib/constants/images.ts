import type { RegionPreference } from "@/types/travel";

interface CuratedVisual {
  url: string;
  accentColor: string;
}

const CITY_VISUALS: Record<string, CuratedVisual> = {
  lis: {
    url: "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#C86D51",
  },
  opo: {
    url: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#3D6A8A",
  },
  kix: {
    url: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#A64B3A",
  },
  hnd: {
    url: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2C5E8A",
  },
  eas: {
    url: "https://images.unsplash.com/photo-1565099824688-e93eb20fe622?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1F6E8C",
  },
  lju: {
    url: "https://images.unsplash.com/photo-1587974928442-77dc3e0dba72?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2E6F5E",
  },
  cph: {
    url: "https://images.unsplash.com/photo-1513622470522-26c3c8a854bc?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2D5B7C",
  },
  rak: {
    url: "https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#B85D3B",
  },
  spu: {
    url: "https://images.unsplash.com/photo-1555990538-c48ab0a194b5?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1E6F9E",
  },
  icn: {
    url: "https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#3A547A",
  },
  blq: {
    url: "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#A9533B",
  },
  kef: {
    url: "https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#295C73",
  },
  oax: {
    url: "https://images.unsplash.com/photo-1518105779142-d975f22f1b0a?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#A4553E",
  },
  bcn: {
    url: "https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#B55D3C",
  },
  fco: {
    url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#9A6242",
  },
  cdg: {
    url: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#425C7C",
  },
  ams: {
    url: "https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#365B7D",
  },
  ath: {
    url: "https://images.unsplash.com/photo-1555993539-1732b0258235?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2F6690",
  },
  ist: {
    url: "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#8A5442",
  },
  bkk: {
    url: "https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#9E6A34",
  },
  sin: {
    url: "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1F6878",
  },
  jfk: {
    url: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2F4E73",
  },
  sfo: {
    url: "https://images.unsplash.com/photo-1501594907352-04cda38ebc29?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#B34B39",
  },
  syd: {
    url: "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1E6B99",
  },
  pek: {
    url: "https://images.unsplash.com/photo-1508804185872-d7badbb00f7d?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#9E4239",
  },
  pvg: {
    url: "https://images.unsplash.com/photo-1548919973-5cef591cdbc9?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2E547C",
  },
  prg: {
    url: "https://images.unsplash.com/photo-1519677100203-a0e668c92439?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#8A5643",
  },
  vie: {
    url: "https://images.unsplash.com/photo-1516550893923-42d28e5677af?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#485E7A",
  },
  nce: {
    url: "https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1F6E9A",
  },
  tpe: {
    url: "https://images.unsplash.com/photo-1552993873-0dd1110e025f?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#335B78",
  },
};

const REGION_VISUALS: Record<RegionPreference, CuratedVisual> = {
  anywhere: {
    url: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#0071EC",
  },
  europe: {
    url: "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2F5E85",
  },
  asia: {
    url: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#335C7D",
  },
  "north-america": {
    url: "https://images.unsplash.com/photo-1501594907352-04cda38ebc29?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#2F4E73",
  },
  "latin-america": {
    url: "https://images.unsplash.com/photo-1518105779142-d975f22f1b0a?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#A4553E",
  },
  "middle-east-africa": {
    url: "https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#B85D3B",
  },
  oceania: {
    url: "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=1200&q=80",
    accentColor: "#1E6B99",
  },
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
 * Generates a lightweight, editorial Apple-style SVG horizon backdrop encoded as a data URI.
 * Guarantees hero imagery never breaks offline or if an external image host fails.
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

function isSafeHttpsImageUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    // Reject deprecated or unreliable hosts
    if (parsed.hostname.includes("source.unsplash.com")) return false;
    if (parsed.hostname.includes("example.com")) return false;
    return parsed.hostname.includes("images.unsplash.com") || parsed.hostname.includes("images.pexels.com");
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
  const normalizedIata = iata.trim().toLowerCase();
  const normalizedCity = city.trim().toLowerCase();

  const byIata = CITY_VISUALS[normalizedIata];
  const byCityName = Object.entries(CITY_VISUALS).find(([key]) =>
    normalizedCity.includes(key)
  )?.[1];
  const byRegion = REGION_VISUALS[region] ?? REGION_VISUALS.anywhere;

  const curated = byIata ?? byCityName ?? byRegion;
  const fallbackUrl = generateDestinationFallbackSvg(
    city,
    country,
    curated.accentColor
  );

  const url = isSafeHttpsImageUrl(rawUrl) ? (rawUrl as string) : curated.url;

  return {
    url,
    fallbackUrl,
    accentColor: curated.accentColor,
  };
}

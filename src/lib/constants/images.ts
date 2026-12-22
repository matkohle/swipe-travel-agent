import type { RegionPreference } from "@/types/travel";

interface CuratedVisual {
  url: string;
  accentColor: string;
}

/**
 * Live-verified Wikipedia / Wikimedia Commons city photography URLs.
 * Every entry matches the actual destination city (zero guessed IDs).
 */
const CITY_VISUALS: Record<string, CuratedVisual> = {
  lis: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Lisbon_%2836831596786%29_%28cropped%29.jpg/3840px-Lisbon_%2836831596786%29_%28cropped%29.jpg",
    accentColor: "#C86D51",
  },
  opo: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Puente_Don_Luis_I%2C_Oporto%2C_Portugal%2C_2012-05-09%2C_DD_13.JPG/3840px-Puente_Don_Luis_I%2C_Oporto%2C_Portugal%2C_2012-05-09%2C_DD_13.JPG",
    accentColor: "#3D6A8A",
  },
  kix: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg/3840px-Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg",
    accentColor: "#A64B3A",
  },
  hnd: {
    url: "https://upload.wikimedia.org/wikipedia/commons/b/b2/Skyscrapers_of_Shinjuku_2009_January.jpg",
    accentColor: "#2C5E8A",
  },
  eas: {
    url: "https://upload.wikimedia.org/wikipedia/commons/f/f4/San_Sebasti%C3%A1n_-_Ayuntamiento_10.jpg",
    accentColor: "#1F6E8C",
  },
  lju: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Ljubljana_Old_Town%2C_Slovenia_%28Old_Camera%29_%2833286165680%29.jpg/3840px-Ljubljana_Old_Town%2C_Slovenia_%28Old_Camera%29_%2833286165680%29.jpg",
    accentColor: "#2E6F5E",
  },
  cph: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/2018_-_Christiansborg_from_the_Marble_Bridge.jpg/3840px-2018_-_Christiansborg_from_the_Marble_Bridge.jpg",
    accentColor: "#2D5B7C",
  },
  rak: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/%22Ein_lebendiger_Ort%2C_der_von_Touristen_und_Einheimischen_gleicherma%C3%9Fen_gesch%C3%A4tzt_wird%22._08.jpg/3840px-%22Ein_lebendiger_Ort%2C_der_von_Touristen_und_Einheimischen_gleicherma%C3%9Fen_gesch%C3%A4tzt_wird%22._08.jpg",
    accentColor: "#B85D3B",
  },
  spu: {
    url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Split_080620-133710-IMG_0968x.jpg",
    accentColor: "#1E6F9E",
  },
  icn: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/%EC%A4%91%ED%99%94%EC%A0%84%EC%9D%98_%EB%82%AE.jpg/3840px-%EC%A4%91%ED%99%94%EC%A0%84%EC%9D%98_%EB%82%AE.jpg",
    accentColor: "#3A547A",
  },
  blq: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Torri_di_Bologna%2C_Bologna.jpg/3840px-Torri_di_Bologna%2C_Bologna.jpg",
    accentColor: "#A9533B",
  },
  kef: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Reykjav%C3%ADk%2C_view_from_Hallgr%C3%ADmskirkja_%282%29.jpg/3840px-Reykjav%C3%ADk%2C_view_from_Hallgr%C3%ADmskirkja_%282%29.jpg",
    accentColor: "#295C73",
  },
  oax: {
    url: "https://upload.wikimedia.org/wikipedia/commons/e/ea/MonteAlbanWest.jpg",
    accentColor: "#A4553E",
  },
  bcn: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Evening_light_over_Barcelona.jpg/3840px-Evening_light_over_Barcelona.jpg",
    accentColor: "#B55D3C",
  },
  fco: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Rom_%28IT%29%2C_Kolosseum_--_2024_--_0610.jpg/3840px-Rom_%28IT%29%2C_Kolosseum_--_2024_--_0610.jpg",
    accentColor: "#9A6242",
  },
  cdg: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg/3840px-La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg",
    accentColor: "#425C7C",
  },
  ath: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Athens_Acropolis_at_Daybreak.jpg/3840px-Athens_Acropolis_at_Daybreak.jpg",
    accentColor: "#2F6690",
  },
  ist: {
    url: "https://upload.wikimedia.org/wikipedia/commons/c/cb/Historical_peninsula_and_modern_skyline_of_Istanbul.jpg",
    accentColor: "#8A5442",
  },
  bkk: {
    url: "https://upload.wikimedia.org/wikipedia/commons/7/7d/4Y1A1159_Bangkok_%2833536795515%29.jpg",
    accentColor: "#9E6A34",
  },
  sin: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/Marina_Bay_Singapore-3499.jpg/3840px-Marina_Bay_Singapore-3499.jpg",
    accentColor: "#1F6878",
  },
  jfk: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg/3840px-View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg",
    accentColor: "#2F4E73",
  },
  sfo: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Golden_Gate_Bridge_as_seen_from_Battery_East.jpg/3840px-Golden_Gate_Bridge_as_seen_from_Battery_East.jpg",
    accentColor: "#B34B39",
  },
  syd: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Sydney_Opera_House_and_Harbour_Bridge_Dusk_%282%29_2019-06-21.jpg/3840px-Sydney_Opera_House_and_Harbour_Bridge_Dusk_%282%29_2019-06-21.jpg",
    accentColor: "#1E6B99",
  },
  prg: {
    url: "https://upload.wikimedia.org/wikipedia/commons/a/a7/Prague_%286365119737%29.jpg",
    accentColor: "#8A5643",
  },
  vie: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Palais_Schwarzenberg_Wien_Sept_2020_1.jpg/3840px-Palais_Schwarzenberg_Wien_Sept_2020_1.jpg",
    accentColor: "#485E7A",
  },
  nce: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Promenade_des_Anglais_Nice_IMG_1255.jpg/3840px-Promenade_des_Anglais_Nice_IMG_1255.jpg",
    accentColor: "#1F6E9A",
  },
  tpe: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Taipei_Skyline_2022.06.29.jpg/3840px-Taipei_Skyline_2022.06.29.jpg",
    accentColor: "#335B78",
  },
  krk: {
    url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Krakow_Rynek_Glowny_panorama_2.jpg/3840px-Krakow_Rynek_Glowny_panorama_2.jpg",
    accentColor: "#8F5A42",
  },
  vlc: {
    url: "https://upload.wikimedia.org/wikipedia/commons/f/fe/Malvarrosa_Beach%2C_Valencia%2C_Spain_%2829812271043%29.jpg",
    accentColor: "#1E6F9E",
  },
};

const CITY_NAME_TO_IATA: Record<string, string> = {
  lisbon: "lis",
  porto: "opo",
  kyoto: "kix",
  tokyo: "hnd",
  "san sebastian": "eas",
  "san sebastián": "eas",
  ljubljana: "lju",
  bled: "lju",
  copenhagen: "cph",
  marrakesh: "rak",
  marrakech: "rak",
  split: "spu",
  hvar: "spu",
  seoul: "icn",
  bologna: "blq",
  reykjavik: "kef",
  reykjavík: "kef",
  oaxaca: "oax",
  barcelona: "bcn",
  rome: "fco",
  paris: "cdg",
  athens: "ath",
  istanbul: "ist",
  bangkok: "bkk",
  singapore: "sin",
  "new york": "jfk",
  "san francisco": "sfo",
  sydney: "syd",
  prague: "prg",
  vienna: "vie",
  nice: "nce",
  taipei: "tpe",
  krakow: "krk",
  kraków: "krk",
  valencia: "vlc",
};

const REGION_VISUALS: Record<RegionPreference, CuratedVisual> = {
  anywhere: {
    url: CITY_VISUALS.lis.url,
    accentColor: "#0071EC",
  },
  europe: {
    url: CITY_VISUALS.blq.url,
    accentColor: "#2F5E85",
  },
  asia: {
    url: CITY_VISUALS.kix.url,
    accentColor: "#335C7D",
  },
  "north-america": {
    url: CITY_VISUALS.sfo.url,
    accentColor: "#2F4E73",
  },
  "latin-america": {
    url: CITY_VISUALS.oax.url,
    accentColor: "#A4553E",
  },
  "middle-east-africa": {
    url: CITY_VISUALS.rak.url,
    accentColor: "#B85D3B",
  },
  oceania: {
    url: CITY_VISUALS.syd.url,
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
  const normalizedIata = iata.trim().toLowerCase();
  const normalizedCity = city.trim().toLowerCase();

  const byIata = CITY_VISUALS[normalizedIata];
  const matchedCityKey = Object.entries(CITY_NAME_TO_IATA).find(([name]) =>
    normalizedCity.includes(name)
  )?.[1];
  const byCity = matchedCityKey ? CITY_VISUALS[matchedCityKey] : undefined;
  const byRegion = REGION_VISUALS[region] ?? REGION_VISUALS.anywhere;

  const curated = byIata ?? byCity ?? byRegion;
  const accentColor = curated.accentColor;
  const fallbackUrl = generateDestinationFallbackSvg(city, country, accentColor);

  if (isVerifiedDestinationImageUrl(rawUrl)) {
    return {
      url: rawUrl as string,
      fallbackUrl,
      accentColor,
    };
  }

  // Only return a curated city photo when it matches this actual city/IATA.
  // Never serve a random wrong-city photo for an unknown destination: fall back
  // cleanly to the bespoke editorial SVG cover if no city match exists yet.
  if (byIata || byCity) {
    return {
      url: curated.url,
      fallbackUrl,
      accentColor,
    };
  }

  return {
    url: fallbackUrl,
    fallbackUrl,
    accentColor,
  };
}

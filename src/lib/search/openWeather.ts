const WEATHER_TIMEOUT_MS = 3_500;
const weatherCache = new Map<string, string | null>();

function describeWmoWeatherCode(code: number): string {
  if (code === 0) return "Clear";
  if (code === 1 || code === 2) return "Partly cloudy";
  if (code === 3) return "Cloudy";
  if (code === 45 || code === 48) return "Misty";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "Showers";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 95) return "Storms";
  return "Mild";
}

/**
 * Queries free, zero-key Open-Meteo geocoding + live forecast APIs to attach current weather context.
 */
export async function fetchDestinationWeatherHint(
  city: string,
  country: string
): Promise<string | null> {
  const cleanCity = city.trim();
  if (!cleanCity) return null;

  const cacheKey = `${cleanCity.toLowerCase()}|${country.trim().toLowerCase()}`;
  if (weatherCache.has(cacheKey)) {
    return weatherCache.get(cacheKey) ?? null;
  }

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cleanCity
    )}&count=4&language=en&format=json`;
    const geoRes = await fetch(geoUrl, {
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    });
    if (!geoRes.ok) {
      weatherCache.set(cacheKey, null);
      return null;
    }

    const geoJson = (await geoRes.json()) as {
      results?: Array<{
        latitude?: number;
        longitude?: number;
        country?: string;
      }>;
    };

    const candidates = geoJson.results ?? [];
    if (candidates.length === 0) {
      weatherCache.set(cacheKey, null);
      return null;
    }

    const countryLower = country.trim().toLowerCase();
    const matched =
      candidates.find((c) =>
        (c.country ?? "").toLowerCase().includes(countryLower)
      ) ?? candidates[0];

    if (
      typeof matched.latitude !== "number" ||
      typeof matched.longitude !== "number"
    ) {
      weatherCache.set(cacheKey, null);
      return null;
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${matched.latitude}&longitude=${matched.longitude}&current=temperature_2m,weather_code&timezone=auto`;
    const forecastRes = await fetch(forecastUrl, {
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    });
    if (!forecastRes.ok) {
      weatherCache.set(cacheKey, null);
      return null;
    }

    const forecastJson = (await forecastRes.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
      };
    };

    const temp = forecastJson.current?.temperature_2m;
    const wmo = forecastJson.current?.weather_code;
    if (typeof temp !== "number") {
      weatherCache.set(cacheKey, null);
      return null;
    }

    const label =
      typeof wmo === "number"
        ? `Now ${Math.round(temp)}°C, ${describeWmoWeatherCode(wmo).toLowerCase()}`
        : `Now ${Math.round(temp)}°C`;

    weatherCache.set(cacheKey, label);
    return label;
  } catch {
    weatherCache.set(cacheKey, null);
    return null;
  }
}

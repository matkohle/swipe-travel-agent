import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import {
  DEEPSEEK_WITHOUT_THINKING,
  DEFAULT_DEEPSEEK_MODEL,
} from "@/lib/ai/deepseekProvider";
import { DEFAULT_GEMINI_MODEL } from "@/lib/ai/geminiProvider";
import type { Place, UserApiKeys } from "@/types/travel";

const TIMEOUT_MS = 12_000;
const MAX_REASON_LENGTH = 180;
/** Prices come from flight and stay APIs only, so any text that hints at one is dropped. */
const MENTIONS_MONEY =
  /[€$£¥]|\b(EUR|USD|GBP|CNY|euros?|dollars?|pounds?|yuan|price[ds]?|fares?|costs?|cheap\w*|affordable|expensive|budget|sav(?:e|es|ing|ings))\b/i;

function buildPrompt(places: Place[]): string {
  const list = places
    .map(({ iata, city, country }) => `${iata}: ${city}, ${country}`)
    .join("\n");
  return `For each city, write one plain sentence (max 25 words) on what makes it worth a stop of a few days. Mention specific sights, food or neighbourhoods. Do not mention money, prices, flights, visas or dates.
Answer with a JSON object that maps each airport code to its sentence.

${list}`;
}

export function parseReasons(
  text: string,
  places: Place[]
): Record<string, string> {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object") return {};
  const reasons: Record<string, string> = {};
  for (const { iata } of places) {
    const reason = (raw as Record<string, unknown>)[iata];
    if (typeof reason !== "string") continue;
    const clean = reason.replaceAll(/\s+/g, " ").trim();
    if (clean && clean.length <= MAX_REASON_LENGTH && !MENTIONS_MONEY.test(clean)) {
      reasons[iata] = clean;
    }
  }
  return reasons;
}

/** Optional nicety: without a key, or on any failure, the caller falls back to route facts. */
export async function describeStopoverCities(
  places: Place[],
  keys: UserApiKeys
): Promise<Record<string, string>> {
  if (places.length === 0) return {};
  const geminiKey = keys.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  const deepseekKey =
    keys.deepseekApiKey?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
  const prompt = buildPrompt(places);

  if (geminiKey) {
    const response = await new GoogleGenAI({
      apiKey: geminiKey,
    }).models.generateContent({
      model:
        keys.geminiModel?.trim() ||
        process.env.GEMINI_MODEL?.trim() ||
        DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
      },
    });
    return parseReasons(response.text ?? "", places);
  }

  if (deepseekKey) {
    const client = new OpenAI({
      baseURL: "https://api.deepseek.com",
      apiKey: deepseekKey,
      maxRetries: 0,
    });
    const completion = await client.chat.completions.create(
      {
        model: process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL,
        response_format: { type: "json_object" },
        ...DEEPSEEK_WITHOUT_THINKING,
        messages: [{ role: "user", content: prompt }],
      },
      { signal: AbortSignal.timeout(TIMEOUT_MS) }
    );
    return parseReasons(completion.choices[0]?.message?.content ?? "", places);
  }

  return {};
}

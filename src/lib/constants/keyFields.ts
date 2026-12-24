import type { KeyTestProvider, UserApiKeys } from "@/types/travel";

export type KeyFieldConfig = {
  provider: KeyTestProvider;
  field: keyof UserApiKeys;
  title: string;
  subtitle: string;
  placeholder: string;
  docsUrl: string;
  docsLabel: string;
};

export const AI_KEY_FIELDS: KeyFieldConfig[] = [
  {
    provider: "gemini",
    field: "geminiApiKey",
    title: "Gemini API Key",
    subtitle: 
      "Suggests trips for your budget and taste. Has a free plan; on it, Google may use what is sent to improve its products",
    placeholder: "Gemini API key…",
    docsUrl: "https://aistudio.google.com/apikey",
    docsLabel: "Get Gemini key",
  },
  {
    provider: "deepseek",
    field: "deepseekApiKey",
    title: "DeepSeek API Key",
    subtitle: 
      "Does the same as Gemini. Not free: it charges a balance that you top up first",
    placeholder: "sk-…",
    docsUrl: "https://platform.deepseek.com/api_keys",
    docsLabel: "Get DeepSeek key",
  },
];

export const TRAVEL_KEY_FIELDS: KeyFieldConfig[] = [
  {
    provider: "serpapi",
    field: "serpApiKey",
    title: "SerpApi Key",
    subtitle:
      "Optional. Adds Google Flights and Google Hotels. Free plan: 250 searches a month",
    placeholder: "SerpApi private key…",
    docsUrl: "https://serpapi.com/manage-api-key",
    docsLabel: "Get SerpApi key",
  },
  {
    provider: "searchapi",
    field: "searchApiKey",
    title: "SearchApi Key",
    subtitle:
      "Optional. Adds Google Flights and Google Hotels. 100 free searches, test uses one",
    placeholder: "SearchApi key…",
    docsUrl: "https://www.searchapi.io/",
    docsLabel: "Get SearchApi key",
  },
  {
    provider: "apify",
    field: "apifyApiToken",
    title: "Apify API Token",
    subtitle: "Optional. Looks up stays and their photos",
    placeholder: "apify_api_…",
    docsUrl: "https://console.apify.com/account/integrations",
    docsLabel: "Get Apify token",
  },
];

/** Tells the two AI keys apart by how they begin, so that one in the wrong field still works. */
export function guessAiProvider(key: string): "gemini" | "deepseek" | null {
  const start = key.trim();
  if (/^sk-/.test(start)) return "deepseek";
  if (/^(AIza|AQ\.)/.test(start)) return "gemini";
  return null;
}

/** Shorter than any real key, longer than what someone types while looking for it. */
export const WHOLE_KEY_LENGTH = 20;

const FIELD_OF = { gemini: "geminiApiKey", deepseek: "deepseekApiKey" } as const;

/**
 * Puts a whole AI key into the field it belongs to. `before` is what the other field held,
 * so that a key pasted over it does not remove it. Returns null if it is in the right place.
 */
export function moveAiKey(
  keys: UserApiKeys,
  field: keyof UserApiKeys,
  before?: string
): { keys: UserApiKeys; provider: "gemini" | "deepseek" } | null {
  const value = keys[field] ?? "";
  const provider = guessAiProvider(value);
  if (!provider || value.trim().length < WHOLE_KEY_LENGTH) return null;
  if (field !== FIELD_OF.gemini && field !== FIELD_OF.deepseek) return null;
  if (FIELD_OF[provider] === field) return null;
  return { keys: { ...keys, [field]: before, [FIELD_OF[provider]]: value }, provider };
}

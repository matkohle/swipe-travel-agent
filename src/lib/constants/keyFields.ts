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

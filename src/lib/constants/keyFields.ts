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
    subtitle: "Powers structured itinerary curation and search grounding",
    placeholder: "Gemini API key…",
    docsUrl: "https://aistudio.google.com/apikey",
    docsLabel: "Get Gemini key",
  },
  {
    provider: "deepseek",
    field: "deepseekApiKey",
    title: "DeepSeek API Key",
    subtitle: "Alternative AI reasoning brain for budget-strict curation",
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
      "250 free searches/mo — Google Flights checkout links + direct Airbnb & Google Hotels listings",
    placeholder: "SerpApi private key…",
    docsUrl: "https://serpapi.com/manage-api-key",
    docsLabel: "Get SerpApi key",
  },
  {
    provider: "searchapi",
    field: "searchApiKey",
    title: "SearchApi Key",
    subtitle:
      "100 free searches — Google Flights + direct airbnb.com/rooms/... listings. Test uses one search",
    placeholder: "SearchApi key…",
    docsUrl: "https://www.searchapi.io/",
    docsLabel: "Get SearchApi key",
  },
  {
    provider: "apify",
    field: "apifyApiToken",
    title: "Apify API Token",
    subtitle: "Optional actor integration for live stay availability & photos",
    placeholder: "apify_api_…",
    docsUrl: "https://console.apify.com/account/integrations",
    docsLabel: "Get Apify token",
  },
];

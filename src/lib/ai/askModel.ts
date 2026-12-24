import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import type { z } from "zod";
import {
  DEEPSEEK_WITHOUT_THINKING,
  DEFAULT_DEEPSEEK_MODEL,
} from "@/lib/ai/deepseekProvider";
import {
  buildGeminiModelCascade,
  isModelNotFoundError,
} from "@/lib/ai/geminiProvider";
import type { AIProviderChoice, UserApiKeys } from "@/types/travel";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

const TIMEOUT_MS = 30_000;
/** DeepSeek sometimes sends an empty answer. The next one is usually fine. */
const MAX_ANSWERS = 2;

export class NoModelKeyError extends Error {
  constructor() {
    super("Add a Gemini or DeepSeek key in Profile to use this.");
    this.name = "NoModelKeyError";
  }
}

async function askGemini(
  apiKey: string,
  modelOverride: string | undefined,
  system: string,
  turns: ChatTurn[]
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const models = buildGeminiModelCascade(modelOverride);
  for (const [index, model] of models.entries()) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: turns.map(({ role, text }) => ({
          role: role === "user" ? "user" : "model",
          parts: [{ text }],
        })),
        config: {
          systemInstruction: system,
          temperature: 0.4,
          responseMimeType: "application/json",
          abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        },
      });
      return response.text ?? "";
    } catch (error) {
      if (index + 1 === models.length || !isModelNotFoundError(error)) throw error;
    }
  }
  return "";
}

async function askDeepSeek(
  apiKey: string,
  system: string,
  turns: ChatTurn[]
): Promise<string> {
  const client = new OpenAI({
    baseURL: "https://api.deepseek.com",
    apiKey,
    timeout: TIMEOUT_MS,
    maxRetries: 1,
  });
  const completion = await client.chat.completions.create({
    model: process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL,
    temperature: 0.4,
    ...DEEPSEEK_WITHOUT_THINKING,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      ...turns.map(({ role, text }) => ({ role, content: text })),
    ],
  });
  return completion.choices[0]?.message?.content ?? "";
}

export function hasModelKey(keys: UserApiKeys): boolean {
  return Boolean(
    keys.geminiApiKey?.trim() ||
      keys.deepseekApiKey?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim()
  );
}

/** Asks the person's own model for JSON and checks its shape. The prompt must say "JSON". */
export async function askModel<T>(params: {
  keys: UserApiKeys;
  provider?: AIProviderChoice;
  system: string;
  turns: ChatTurn[];
  schema: z.ZodType<T>;
}): Promise<T> {
  const { keys, provider, system, turns, schema } = params;
  const gemini = keys.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  const deepseek = keys.deepseekApiKey?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
  if (!gemini && !deepseek) throw new NoModelKeyError();
  const isDeepSeek = deepseek !== undefined && deepseek !== "" && (provider === "deepseek" || !gemini);
  for (let attempt = 1; ; attempt += 1) {
    const text = isDeepSeek
      ? await askDeepSeek(deepseek, system, turns)
      : await askGemini(gemini ?? "", keys.geminiModel, system, turns);
    try {
      const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
      return schema.parse(JSON.parse(json));
    } catch (error) {
      if (attempt === MAX_ANSWERS) throw error;
    }
  }
}

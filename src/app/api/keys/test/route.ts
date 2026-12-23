import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import {
  DEEPSEEK_WITHOUT_THINKING,
  DEFAULT_DEEPSEEK_MODEL,
} from "@/lib/ai/deepseekProvider";
import { readSessionFromRequest } from "@/lib/auth/session";
import {
  buildGeminiModelCascade,
  isModelNotFoundError,
} from "@/lib/ai/geminiProvider";
import { sanitizeProviderError } from "@/lib/ai/providerRouter";
import {
  KeyTestRequestSchema,
  type KeyTestResponse,
} from "@/types/travel";

const KEY_TEST_TIMEOUT_MS = 10_000;

function sanitizeErrorDetail(error: unknown, apiKey: string): string {
  return sanitizeProviderError(error, apiKey);
}

async function testGeminiKey(
  apiKey: string,
  modelOverride?: string
): Promise<{ ok: boolean; modelUsed?: string; detail: string }> {
  const ai = new GoogleGenAI({ apiKey });
  const models = buildGeminiModelCascade(modelOverride);

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: "ok",
        config: {
          maxOutputTokens: 8,
          temperature: 0,
          abortSignal: AbortSignal.timeout(KEY_TEST_TIMEOUT_MS),
        },
      });
      const text = response.text?.trim() ?? "";
      return {
        ok: true,
        modelUsed: model,
        detail: text
          ? `Verified Gemini API key on model ${model}.`
          : `Connected to Gemini model ${model}.`,
      };
    } catch (error) {
      const hasNext = i + 1 < models.length;
      if (hasNext && isModelNotFoundError(error)) {
        continue;
      }
      return {
        ok: false,
        modelUsed: model,
        detail: sanitizeErrorDetail(error, apiKey),
      };
    }
  }

  return {
    ok: false,
    detail: "No Gemini model in the cascade succeeded.",
  };
}

async function testDeepSeekKey(
  apiKey: string,
  modelOverride?: string
): Promise<{ ok: boolean; modelUsed?: string; detail: string }> {
  const model = modelOverride?.trim() || DEFAULT_DEEPSEEK_MODEL;
  const client = new OpenAI({
    baseURL: "https://api.deepseek.com",
    apiKey,
    timeout: KEY_TEST_TIMEOUT_MS,
    maxRetries: 0,
  });

  try {
    await client.chat.completions.create(
      {
        model,
        messages: [{ role: "user", content: "ok" }],
        max_tokens: 4,
        ...DEEPSEEK_WITHOUT_THINKING,
      },
      { signal: AbortSignal.timeout(KEY_TEST_TIMEOUT_MS) }
    );

    return {
      ok: true,
      modelUsed: model,
      detail: `Verified DeepSeek API key on model ${model}.`,
    };
  } catch (error) {
    return {
      ok: false,
      modelUsed: model,
      detail: sanitizeErrorDetail(error, apiKey),
    };
  }
}

async function testSerpApiKey(
  apiKey: string
): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetch(
      `https://serpapi.com/account?api_key=${encodeURIComponent(apiKey)}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(KEY_TEST_TIMEOUT_MS),
      }
    );

    const payload = (await res.json().catch(() => null)) as {
      error?: string;
      plan_name?: string;
      total_searches_left?: number;
    } | null;

    if (!res.ok || payload?.error) {
      return {
        ok: false,
        detail: payload?.error || `SerpApi responded with HTTP ${res.status}.`,
      };
    }

    const plan = payload?.plan_name ? `${payload.plan_name}` : "Active";
    const left =
      typeof payload?.total_searches_left === "number"
        ? ` (${payload.total_searches_left} searches left)`
        : "";
    return {
      ok: true,
      detail: `Verified SerpApi key · ${plan}${left}.`,
    };
  } catch (error) {
    return {
      ok: false,
      detail: sanitizeErrorDetail(error, apiKey),
    };
  }
}

async function testSearchApiKey(
  apiKey: string
): Promise<{ ok: boolean; detail: string }> {
  try {
    const sp = new URLSearchParams({
      engine: "google",
      q: "coffee",
      num: "1",
      api_key: apiKey,
    });
    const res = await fetch(
      `https://www.searchapi.io/api/v1/search?${sp.toString()}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(KEY_TEST_TIMEOUT_MS),
      }
    );

    const payload = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;

    if (!res.ok || payload?.error) {
      return {
        ok: false,
        detail:
          payload?.error ||
          payload?.message ||
          `SearchApi responded with HTTP ${res.status}.`,
      };
    }

    return {
      ok: true,
      detail: "Verified SearchApi key with live search probe.",
    };
  } catch (error) {
    return {
      ok: false,
      detail: sanitizeErrorDetail(error, apiKey),
    };
  }
}

async function testApifyToken(
  apiKey: string
): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetch(
      `https://api.apify.com/v2/users/me?token=${encodeURIComponent(apiKey)}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(KEY_TEST_TIMEOUT_MS),
      }
    );

    const payload = (await res.json().catch(() => null)) as {
      error?: { message?: string };
      data?: { username?: string; email?: string };
    } | null;

    if (!res.ok || payload?.error) {
      return {
        ok: false,
        detail:
          payload?.error?.message || `Apify responded with HTTP ${res.status}.`,
      };
    }

    const handle = payload?.data?.username || payload?.data?.email || "account";
    return {
      ok: true,
      detail: `Verified Apify token for ${handle}.`,
    };
  } catch (error) {
    return {
      ok: false,
      detail: sanitizeErrorDetail(error, apiKey),
    };
  }
}

/**
 * Runs a live minimal connectivity probe against the requested AI or travel data provider.
 */
export async function POST(request: Request) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return Response.json(
      { error: "Sign in with Google required" },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body" },
      {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const parsed = KeyTestRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid key test request",
        issues: parsed.error.issues,
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const { provider, apiKey, model } = parsed.data;
  const startedAt = performance.now();

  let probeResult: { ok: boolean; modelUsed?: string; detail: string };
  switch (provider) {
    case "gemini":
      probeResult = await testGeminiKey(apiKey, model);
      break;
    case "deepseek":
      probeResult = await testDeepSeekKey(apiKey, model);
      break;
    case "serpapi":
      probeResult = await testSerpApiKey(apiKey);
      break;
    case "searchapi":
      probeResult = await testSearchApiKey(apiKey);
      break;
    case "apify":
      probeResult = await testApifyToken(apiKey);
      break;
  }

  const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
  const payload: KeyTestResponse = {
    ok: probeResult.ok,
    provider,
    ...(probeResult.modelUsed ? { modelUsed: probeResult.modelUsed } : {}),
    detail: probeResult.detail,
    latencyMs,
  };

  return Response.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}

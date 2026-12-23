"use client";

import React, { useEffect, useId, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  AIProviderChoice,
  ItineraryDiagnostics,
  KeyTestProvider,
  KeyTestResponse,
  ProviderStatus,
  UserApiKeys,
} from "@/types/travel";

interface KeyVaultViewProps {
  embedded?: boolean;
  apiKeys: UserApiKeys;
  providerStatus: ProviderStatus | null;
  selectedProvider: AIProviderChoice;
  diagnostics: ItineraryDiagnostics | null;
  hasAnyAiKey: boolean;
  hasLiveTravelEngine: boolean;
  onSelectProvider: (
    choice: AIProviderChoice,
    options?: { refresh?: boolean; overrideKeys?: UserApiKeys }
  ) => void;
  onSaveApiKeys: (next: UserApiKeys) => void;
  onClearApiKeys: () => void;
  onTestApiKey: (
    provider: KeyTestProvider,
    apiKey: string,
    model?: string
  ) => Promise<KeyTestResponse>;
  onRefreshTrips: (
    overrideKeys?: UserApiKeys,
    overrideProvider?: AIProviderChoice
  ) => Promise<void>;
  onGoToDiscover?: () => void;
}

const GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Recommended)" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
] as const;

type KeyFieldConfig = {
  provider: KeyTestProvider;
  field: keyof UserApiKeys;
  title: string;
  subtitle: string;
  placeholder: string;
  docsUrl: string;
  docsLabel: string;
};

const AI_KEY_FIELDS: KeyFieldConfig[] = [
  {
    provider: "gemini",
    field: "geminiApiKey",
    title: "Gemini API Key",
    subtitle: "Powers structured itinerary curation and search grounding",
    placeholder: "AIzaSy…",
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

const TRAVEL_KEY_FIELDS: KeyFieldConfig[] = [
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

function sanitizeKeysDraft(draft: UserApiKeys): UserApiKeys {
  const clean = (v?: string) => {
    const trimmed = v?.trim();
    return trimmed ? trimmed : undefined;
  };
  return {
    geminiApiKey: clean(draft.geminiApiKey),
    geminiModel: clean(draft.geminiModel) || "gemini-3.5-flash-lite",
    deepseekApiKey: clean(draft.deepseekApiKey),
    serpApiKey: clean(draft.serpApiKey),
    searchApiKey: clean(draft.searchApiKey),
    apifyApiToken: clean(draft.apifyApiToken),
  };
}

export function KeyVaultView({
  embedded = false,
  apiKeys,
  providerStatus,
  selectedProvider,
  diagnostics,
  hasAnyAiKey,
  hasLiveTravelEngine,
  onSelectProvider,
  onSaveApiKeys,
  onClearApiKeys,
  onTestApiKey,
  onRefreshTrips,
  onGoToDiscover,
}: KeyVaultViewProps) {
  const sectionId = useId();
  const [draft, setDraft] = useState<UserApiKeys>(() => ({
    ...apiKeys,
    geminiModel:
      apiKeys.geminiModel ||
      providerStatus?.defaultGeminiModel ||
      "gemini-3.5-flash-lite",
  }));
  const [revealed, setRevealed] = useState<Record<KeyTestProvider, boolean>>({
    gemini: false,
    deepseek: false,
    serpapi: false,
    searchapi: false,
    apify: false,
  });
  const [testingProvider, setTestingProvider] =
    useState<KeyTestProvider | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<KeyTestProvider, KeyTestResponse>>
  >({});
  const [isSavingAndRefreshing, setIsSavingAndRefreshing] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [refreshedToast, setRefreshedToast] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    setDraft({
      ...apiKeys,
      geminiModel:
        apiKeys.geminiModel ||
        providerStatus?.defaultGeminiModel ||
        "gemini-3.5-flash-lite",
    });
  }, [apiKeys, providerStatus?.defaultGeminiModel]);

  const hasByokGemini = Boolean(draft.geminiApiKey?.trim());
  const hasServerGemini = Boolean(providerStatus?.configured.includes("gemini"));
  const hasGemini = hasByokGemini || hasServerGemini;

  const hasByokDeepSeek = Boolean(draft.deepseekApiKey?.trim());
  const hasServerDeepSeek = Boolean(
    providerStatus?.configured.includes("deepseek")
  );
  const hasDeepSeek = hasByokDeepSeek || hasServerDeepSeek;

  const effectiveSelectedProvider: AIProviderChoice =
    selectedProvider === "gemini" && hasGemini
      ? "gemini"
      : selectedProvider === "deepseek" && hasDeepSeek
        ? "deepseek"
        : "auto";

  const activeAiSummary = (() => {
    const geminiLabel = `${hasByokGemini ? "BYOK" : "Server"} Gemini (${
      draft.geminiModel || providerStatus?.defaultGeminiModel || "gemini-3.5-flash-lite"
    })`;
    const deepSeekLabel = `${hasByokDeepSeek ? "BYOK" : "Server"} DeepSeek`;

    if (effectiveSelectedProvider === "deepseek" && hasDeepSeek) {
      return `${deepSeekLabel} · Active`;
    }
    if (effectiveSelectedProvider === "gemini" && hasGemini) {
      return `${geminiLabel} · Active`;
    }
    if (hasGemini && hasDeepSeek) {
      return hasByokDeepSeek && !hasByokGemini
        ? `Auto · DeepSeek → Gemini`
        : `Auto · Gemini → DeepSeek`;
    }
    if (hasGemini) return geminiLabel;
    if (hasDeepSeek) return deepSeekLabel;
    if (hasAnyAiKey) return "Configured";
    return "Demo Fallback";
  })();

  const isServerKeyActive = (provider: KeyTestProvider): boolean => {
    switch (provider) {
      case "gemini":
        return hasServerGemini;
      case "deepseek":
        return hasServerDeepSeek;
      case "serpapi":
        return Boolean(providerStatus?.liveTravelEngines.includes("serpapi"));
      case "searchapi":
        return Boolean(providerStatus?.liveTravelEngines.includes("searchapi"));
      case "apify":
        return Boolean(providerStatus?.liveTravelEngines.includes("apify"));
    }
  };

  const showQuotaSwitchBanner =
    Boolean(
      diagnostics?.warningDetail &&
        /429|quota|rate[- ]?limit/i.test(diagnostics.warningDetail)
    ) &&
    hasDeepSeek &&
    effectiveSelectedProvider !== "deepseek";

  const activeTravelEngineSummary = (() => {
    const activeEngines: string[] = [];
    if (
      draft.serpApiKey?.trim() ||
      providerStatus?.liveTravelEngines.includes("serpapi")
    ) {
      activeEngines.push("SerpApi");
    }
    if (
      draft.searchApiKey?.trim() ||
      providerStatus?.liveTravelEngines.includes("searchapi")
    ) {
      activeEngines.push("SearchApi");
    }
    if (
      draft.apifyApiToken?.trim() ||
      providerStatus?.liveTravelEngines.includes("apify")
    ) {
      activeEngines.push("Apify");
    }
    if (activeEngines.length > 0) return activeEngines.join(" · ");
    if (
      diagnostics?.travelDataEngine &&
      diagnostics.travelDataEngine.toLowerCase() !== "none"
    ) {
      return diagnostics.travelDataEngine;
    }
    if (hasLiveTravelEngine) return "Active";
    return "None (Search Links)";
  })();

  const handleTest = async (cfg: KeyFieldConfig) => {
    const keyVal = (draft[cfg.field] ?? "").trim();
    if (keyVal.length < 6) {
      setTestResults((prev) => ({
        ...prev,
        [cfg.provider]: {
          ok: false,
          provider: cfg.provider,
          detail: "Enter at least 6 characters before testing.",
          latencyMs: 0,
        },
      }));
      return;
    }

    setTestingProvider(cfg.provider);
    try {
      const result = await onTestApiKey(
        cfg.provider,
        keyVal,
        cfg.provider === "gemini"
          ? draft.geminiModel || "gemini-3.5-flash-lite"
          : undefined
      );
      setTestResults((prev) => ({ ...prev, [cfg.provider]: result }));
      if (result.ok) {
        const cleaned = sanitizeKeysDraft(draft);
        onSaveApiKeys(cleaned);
        setSavedToast(true);
        window.setTimeout(() => setSavedToast(false), 2200);
      }
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [cfg.provider]: {
          ok: false,
          provider: cfg.provider,
          detail:
            err instanceof Error ? err.message : "Could not test key right now.",
          latencyMs: 0,
        },
      }));
    } finally {
      setTestingProvider((prev) => (prev === cfg.provider ? null : prev));
    }
  };

  /** Saves as soon as a field is left, so a typed or emptied key is never silently lost. */
  const persistDraft = (next: UserApiKeys) => {
    const cleaned = sanitizeKeysDraft(next);
    const hasChanged = [...AI_KEY_FIELDS, ...TRAVEL_KEY_FIELDS].some(
      ({ field }) => (cleaned[field] ?? "") !== (apiKeys[field] ?? "")
    );
    if (!hasChanged) return;
    onSaveApiKeys(cleaned);
    const lostSelectedBrain =
      (selectedProvider === "gemini" &&
        !cleaned.geminiApiKey &&
        !hasServerGemini) ||
      (selectedProvider === "deepseek" &&
        !cleaned.deepseekApiKey &&
        !hasServerDeepSeek);
    if (lostSelectedBrain) onSelectProvider("auto", { refresh: false });
  };

  const handleRemove = (cfg: KeyFieldConfig) => {
    const next = { ...draft, [cfg.field]: undefined };
    setDraft(next);
    setTestResults((prev) => ({ ...prev, [cfg.provider]: undefined }));
    persistDraft(next);
  };

  const handleSelectAiBrain = (choice: AIProviderChoice) => {
    const cleaned = sanitizeKeysDraft(draft);
    onSaveApiKeys(cleaned);
    onSelectProvider(choice, { refresh: true, overrideKeys: cleaned });
    setSavedToast(true);
    setRefreshedToast(true);
    window.setTimeout(() => setSavedToast(false), 2400);
  };

  const handleSaveAndRefresh = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeKeysDraft(draft);
    onSaveApiKeys(cleaned);
    setSavedToast(true);
    setIsSavingAndRefreshing(true);
    try {
      await onRefreshTrips(cleaned, effectiveSelectedProvider);
      setRefreshedToast(true);
    } finally {
      setIsSavingAndRefreshing(false);
      window.setTimeout(() => setSavedToast(false), 2600);
    }
  };

  const renderKeyRow = (cfg: KeyFieldConfig, idx: number) => {
    const value = draft[cfg.field] ?? "";
    const isRevealed = revealed[cfg.provider];
    const isTesting = testingProvider === cfg.provider;
    const testResult = testResults[cfg.provider];
    const isSaved = Boolean(apiKeys[cfg.field]?.trim());
    const statusId = `${sectionId}-${cfg.provider}-status`;

    return (
      <div
        key={cfg.provider}
        className="p-4 space-y-3"
        style={{
          borderTop: idx > 0 ? "0.5px solid var(--separator)" : "none",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`${sectionId}-${cfg.provider}`}
                className="t-subhead font-semibold block"
              >
                {cfg.title}
              </label>
              {isServerKeyActive(cfg.provider) && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 t-caption-2 font-semibold"
                  style={{
                    background: "var(--bg-grouped)",
                    color: "var(--green-text)",
                    border: "0.5px solid var(--separator)",
                  }}
                >
                  Server Key Active
                </span>
              )}
            </div>
            <p className="t-caption-1 t-secondary mt-0.5 leading-snug">
              {cfg.subtitle}
            </p>
          </div>
          <a
            href={cfg.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 -my-2 px-1 t-caption-1 font-semibold no-underline shrink-0"
            style={{ color: "var(--accent-text)" }}
          >
            <span>{cfg.docsLabel}</span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </a>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              id={`${sectionId}-${cfg.provider}`}
              type={isRevealed ? "text" : "password"}
              value={value}
              onChange={(e) => {
                const nextVal = e.target.value;
                setDraft((prev) => ({ ...prev, [cfg.field]: nextVal }));
                if (testResults[cfg.provider]) {
                  setTestResults((prev) => {
                    const copy = { ...prev };
                    delete copy[cfg.provider];
                    return copy;
                  });
                }
              }}
              onBlur={() => persistDraft(draft)}
              aria-describedby={statusId}
              placeholder={cfg.placeholder}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-[12px] pl-3.5 pr-12 t-subhead outline-none"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
            />
            <button
              type="button"
              onClick={() =>
                setRevealed((prev) => ({
                  ...prev,
                  [cfg.provider]: !prev[cfg.provider],
                }))
              }
              aria-label={
                isRevealed ? `Hide ${cfg.title}` : `Show ${cfg.title}`
              }
              className="absolute right-0 top-1/2 -translate-y-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-full cursor-pointer"
              style={{ color: "var(--label-2)" }}
            >
              {isRevealed ? (
                <EyeOff className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <Eye className="h-4.5 w-4.5" strokeWidth={1.9} aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={isTesting}
            onClick={() => handleTest(cfg)}
            className="apple-btn apple-btn--tinted shrink-0 disabled:opacity-50"
            style={{ padding: "0 16px" }}
          >
            {isTesting ? "Testing…" : "Test"}
          </button>
        </div>

        {/* Always the same height, so saving on blur never moves what is being tapped */}
        <div className="flex min-h-[44px] items-center justify-between gap-2">
          <p id={statusId} role="status" className="t-caption-1 t-secondary">
            {isSaved
              ? "Saved in this browser only"
              : isServerKeyActive(cfg.provider)
                ? "Using the key set up on Drift's server"
                : "No key saved in this browser"}
          </p>
          {isSaved && (
            <button
              type="button"
              onClick={() => handleRemove(cfg)}
              aria-label={`Remove ${cfg.title}`}
              className="apple-btn apple-btn--plain shrink-0 text-[0.9375rem]"
              style={{ color: "var(--red-text)", padding: "0 8px" }}
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Remove</span>
            </button>
          )}
        </div>

        {/* Gemini Model Selector */}
        {cfg.provider === "gemini" && (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`${sectionId}-gemini-model`}
              className="t-caption-1 font-medium t-secondary"
            >
              Gemini Model
            </label>
            <select
              id={`${sectionId}-gemini-model`}
              value={draft.geminiModel || "gemini-3.5-flash-lite"}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, geminiModel: e.target.value }))
              }
              className="min-h-[44px] rounded-[12px] px-3 t-footnote font-medium outline-none cursor-pointer"
              style={{
                background: "var(--fill-2)",
                color: "var(--label)",
              }}
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Inline Test Verification Result */}
        {testResult && (
          <div
            role="status"
            className="rounded-[12px] px-3 py-2 flex items-start gap-2"
            style={{
              background: "var(--bg-grouped)",
              color: testResult.ok ? "var(--green-text)" : "var(--red-text)",
            }}
          >
            {testResult.ok ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 t-caption-1">
              <span className="font-semibold">
                {testResult.ok ? "Verified" : "Verification failed"}
                {testResult.latencyMs > 0 ? ` · ${testResult.latencyMs}ms` : ""}
              </span>
              <span className="t-secondary block">{testResult.detail}</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="API Keys Vault" className="space-y-5">
      {!embedded && (
        <header className="px-1">
          <h1 className="t-large-title tracking-tight">Keys Vault</h1>
          <p className="t-subhead t-secondary mt-0.5">
            Bring your own AI and live flight/stay API keys for real-time fares
            and direct Airbnb listings.
          </p>
        </header>
      )}

      {/* Live Stack Status Header Card */}
      <div className="apple-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound
              className="h-4.5 w-4.5"
              style={{ color: "var(--accent-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Live Stack Status</h2>
          </div>
          {savedToast && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 t-caption-1 font-semibold"
              style={{
                background: "var(--fill-2)",
                color: "var(--green-text)",
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              <span>Saved</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            className="rounded-[14px] p-3 flex items-start gap-2.5"
            style={{ background: "var(--bg-grouped)" }}
          >
            <Cpu
              className="h-4.5 w-4.5 shrink-0 mt-0.5"
              style={{ color: "var(--accent-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="t-caption-1 font-medium t-secondary">
                Active AI Brain
              </div>
              <div className="t-subhead font-semibold truncate mt-0.5">
                {activeAiSummary}
              </div>
            </div>
          </div>

          <div
            className="rounded-[14px] p-3 flex items-start gap-2.5"
            style={{ background: "var(--bg-grouped)" }}
          >
            <Globe
              className="h-4.5 w-4.5 shrink-0 mt-0.5"
              style={{
                color:
                  activeTravelEngineSummary === "None (Search Links)"
                    ? "var(--orange-text)"
                    : "var(--green-text)",
              }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="t-caption-1 font-medium t-secondary">
                Live Travel Engine
              </div>
              <div className="t-subhead font-semibold truncate mt-0.5">
                {activeTravelEngineSummary}
              </div>
            </div>
          </div>
        </div>

        {/* Direct Active AI Brain Switcher */}
        <div
          className="rounded-[14px] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          style={{ background: "var(--bg-grouped)" }}
        >
          <div className="min-w-0">
            <div className="t-subhead font-semibold">Active AI Brain</div>
            <p className="t-caption-1 t-secondary">
              Switch immediately between Auto fallback, Gemini, and DeepSeek.
            </p>
          </div>
          <div
            role="group"
            aria-label="Choose active AI brain"
            className="apple-segmented shrink-0 self-start sm:self-auto"
          >
            {(
              [
                { value: "auto", label: "Auto", enabled: hasGemini || hasDeepSeek },
                { value: "gemini", label: "Gemini", enabled: hasGemini },
                { value: "deepseek", label: "DeepSeek", enabled: hasDeepSeek },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={!opt.enabled}
                aria-pressed={effectiveSelectedProvider === opt.value}
                onClick={() => handleSelectAiBrain(opt.value)}
                className="apple-segmented-btn disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {showQuotaSwitchBanner && (
          <div
            className="rounded-[14px] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            style={{
              background: "var(--bg-grouped)",
              border: "0.5px solid var(--separator)",
            }}
          >
            <p
              className="t-caption-1 font-medium"
              style={{ color: "var(--orange-text)" }}
            >
              Gemini hit its rate/quota limit. Switch directly to your DeepSeek
              key to generate live trips right now.
            </p>
            <button
              type="button"
              onClick={() => {
                handleSelectAiBrain("deepseek");
                onGoToDiscover?.();
              }}
              className="apple-btn apple-btn--prominent shrink-0"
              style={{ minHeight: "44px", padding: "0 14px", fontSize: "0.875rem" }}
            >
              Switch to DeepSeek &amp; Discover
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSaveAndRefresh} className="space-y-5">
        {/* AI Brain (BYOK) Section */}
        <section aria-labelledby={`${sectionId}-ai-heading`}>
          <h2
            id={`${sectionId}-ai-heading`}
            className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
          >
            AI Brain (BYOK)
          </h2>
          <div className="apple-card overflow-hidden">
            {AI_KEY_FIELDS.map((cfg, idx) => renderKeyRow(cfg, idx))}
          </div>
        </section>

        {/* Live Flights & Exact Airbnb Listings (BYOK) Section */}
        <section aria-labelledby={`${sectionId}-travel-heading`}>
          <h2
            id={`${sectionId}-travel-heading`}
            className="px-3 pb-1.5 t-footnote font-semibold uppercase tracking-wide t-secondary"
          >
            Live Flights &amp; Exact Airbnb Listings (BYOK)
          </h2>
          <div className="apple-card overflow-hidden">
            {TRAVEL_KEY_FIELDS.map((cfg, idx) => renderKeyRow(cfg, idx))}
          </div>
        </section>

        {/* Privacy Note */}
        <div
          className="rounded-[16px] px-4 py-3 flex items-start gap-2.5"
          style={{
            background: "var(--bg-cell)",
            border: "0.5px solid var(--separator)",
          }}
        >
          <Lock
            className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
          <p className="t-caption-1 t-secondary leading-relaxed">
            Keys are stored locally in your browser via <code>localStorage</code>{" "}
            and sent through Drift only for trip searches, booking links and key
            tests. They are never saved to a server database, so add them once on
            each device you use.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={isSavingAndRefreshing}
              className="apple-btn apple-btn--prominent flex-1 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4.5 w-4.5 ${
                  isSavingAndRefreshing ? "animate-spin" : ""
                }`}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                {isSavingAndRefreshing
                  ? "Saving & Refreshing Trips…"
                  : "Save Keys & Refresh Trips"}
              </span>
            </button>

            {refreshedToast && onGoToDiscover && (
              <button
                type="button"
                onClick={onGoToDiscover}
                className="apple-btn apple-btn--tinted shrink-0"
              >
                Open Search
              </button>
            )}
          </div>

          {!confirmingClear ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setConfirmingClear(true)}
                className="apple-btn apple-btn--plain"
                style={{ color: "var(--red-text)" }}
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                <span>Clear Saved Keys</span>
              </button>
            </div>
          ) : (
            <div
              role="alert"
              className="apple-card p-4 space-y-3"
            >
              <div>
                <div
                  className="t-subhead font-semibold"
                  style={{ color: "var(--red-text)" }}
                >
                  Clear all saved BYOK API keys?
                </div>
                <p className="t-caption-1 t-secondary mt-0.5">
                  Removes Gemini, DeepSeek, SerpApi, SearchApi, and Apify keys
                  from this browser.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  className="apple-btn apple-btn--tinted flex-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearApiKeys();
                    onSelectProvider("auto", { refresh: false });
                    setDraft({
                      geminiModel:
                        providerStatus?.defaultGeminiModel ||
                        "gemini-3.5-flash-lite",
                    });
                    setTestResults({});
                    setConfirmingClear(false);
                  }}
                  className="apple-btn apple-btn--destructive flex-1"
                >
                  Confirm Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </section>
  );
}

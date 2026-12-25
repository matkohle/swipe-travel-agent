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
import { KeySyncSwitch, type KeySync } from "@/components/KeySyncSwitch";
import {
  AI_KEY_FIELDS,
  TRAVEL_KEY_FIELDS,
  WHOLE_KEY_LENGTH,
  moveAiKey,
  type KeyFieldConfig,
} from "@/lib/constants/keyFields";
import {
  AIProviderChoice,
  ItineraryDiagnostics,
  KeyTestProvider,
  KeyTestResponse,
  ProviderStatus,
  UserApiKeys,
} from "@/types/travel";

export interface KeyVaultViewProps {
  accountEmail: string;
  apiKeys: UserApiKeys;
  providerStatus: ProviderStatus | null;
  selectedProvider: AIProviderChoice;
  diagnostics: ItineraryDiagnostics | null;
  hasAnyAiKey: boolean;
  hasLiveTravelEngine: boolean;
  onSelectProvider: (choice: AIProviderChoice) => void;
  onSaveApiKeys: (next: UserApiKeys) => void;
  onClearApiKeys: () => void;
  keySync: KeySync;
  onTestApiKey: (
    provider: KeyTestProvider,
    apiKey: string,
    model?: string
  ) => Promise<KeyTestResponse>;
  onRefreshTrips: (
    overrideKeys?: UserApiKeys,
    overrideProvider?: AIProviderChoice
  ) => Promise<void>;
  onGoToDeck?: () => void;
}

const GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Recommended)" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
] as const;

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
  accountEmail,
  apiKeys,
  providerStatus,
  selectedProvider,
  diagnostics,
  hasAnyAiKey,
  hasLiveTravelEngine,
  onSelectProvider,
  onSaveApiKeys,
  onClearApiKeys,
  keySync,
  onTestApiKey,
  onRefreshTrips,
  onGoToDeck,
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
  const [movedNote, setMovedNote] = useState<string | null>(null);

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
    const geminiLabel = `${hasByokGemini ? "Your" : "Server"} Gemini (${
      draft.geminiModel || providerStatus?.defaultGeminiModel || "gemini-3.5-flash-lite"
    })`;
    const deepSeekLabel = `${hasByokDeepSeek ? "Your" : "Server"} DeepSeek`;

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
    return "None (built-in trips)";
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
    const activeEngines: string[] = ["Kiwi.com", "trivago"];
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
    return "None (estimates)";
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
    if (lostSelectedBrain) onSelectProvider("auto");
  };

  /** Saves a whole key, after putting it into the field it belongs to. */
  const keepKey = (cfg: KeyFieldConfig, next: UserApiKeys, before?: string) => {
    const moved = moveAiKey(next, cfg.field, before);
    if (moved) {
      setMovedNote(
        `That was a ${moved.provider === "gemini" ? "Gemini" : "DeepSeek"} key, so Drift put it there.`
      );
    }
    setDraft(moved?.keys ?? next);
    persistDraft(moved?.keys ?? next);
  };

  /** A pasted key is kept at once. A typed one may still grow, so it moves only at the end. */
  const handleKeyInput = (cfg: KeyFieldConfig, value: string) => {
    const before = draft[cfg.field] ?? "";
    const next = { ...draft, [cfg.field]: value };
    setMovedNote(null);
    setTestResults((prev) => ({ ...prev, [cfg.provider]: undefined }));
    const isTyped = Math.abs(value.length - before.length) <= 1;
    const isWhole = value.trim().length >= WHOLE_KEY_LENGTH;
    if (isWhole && !(isTyped && moveAiKey(next, cfg.field))) keepKey(cfg, next, before || undefined);
    else setDraft(next);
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
    onSelectProvider(choice);
    setSavedToast(true);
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
          borderTop: idx > 0 ? "1px solid var(--separator)" : "none",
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
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 t-caption-2 font-semibold"
                  style={{
                    background: "var(--bg-grouped)",
                    color: "var(--green-text)",
                    border: "1px solid var(--separator)",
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
              onChange={(e) => handleKeyInput(cfg, e.target.value)}
              onBlur={() => keepKey(cfg, draft)}
              aria-describedby={statusId}
              placeholder={cfg.placeholder}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-[var(--radius-sm)] pl-3.5 pr-12 t-subhead outline-none"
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
              className="absolute right-0 top-1/2 -translate-y-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-sm)] cursor-pointer"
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
          <p
            id={statusId}
            role="status"
            className="inline-flex items-center gap-1.5 t-caption-1 font-medium"
            style={{ color: isSaved ? "var(--green-text)" : "var(--label-2)" }}
          >
            {isSaved && (
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            )}
            {isSaved
              ? `Saved for ${accountEmail} in this browser`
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
              className="min-h-[44px] rounded-[var(--radius-sm)] px-3 t-footnote font-medium outline-none cursor-pointer"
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
            className="rounded-[var(--radius-sm)] px-3 py-2 flex items-start gap-2"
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
    <section aria-label="Your keys" className="space-y-5">
      {/* Status Header Card */}
      <div className="apple-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound
              className="h-4.5 w-4.5"
              style={{ color: "var(--accent-text)" }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <h2 className="t-headline">Your Keys</h2>
          </div>
          {savedToast && (
            <span
              className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-0.5 t-caption-1 font-semibold"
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
            className="rounded-[var(--radius-sm)] p-3 flex items-start gap-2.5"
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
                AI trip ideas
              </div>
              <div className="t-subhead font-semibold truncate mt-0.5">
                {activeAiSummary}
              </div>
            </div>
          </div>

          <div
            className="rounded-[var(--radius-sm)] p-3 flex items-start gap-2.5"
            style={{ background: "var(--bg-grouped)" }}
          >
            <Globe
              className="h-4.5 w-4.5 shrink-0 mt-0.5"
              style={{
                color:
                  activeTravelEngineSummary === "None (estimates)"
                    ? "var(--orange-text)"
                    : "var(--green-text)",
              }}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="t-caption-1 font-medium t-secondary">
                Live prices
              </div>
              <div className="t-subhead font-semibold truncate mt-0.5">
                {activeTravelEngineSummary}
              </div>
            </div>
          </div>
        </div>

        {/* Direct Active AI Brain Switcher */}
        <div
          className="rounded-[var(--radius-sm)] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          style={{ background: "var(--bg-grouped)" }}
        >
          <div className="min-w-0">
            <div className="t-subhead font-semibold">AI provider</div>
            <p className="t-caption-1 t-secondary">
              Auto uses the second one when the first one fails.
            </p>
          </div>
          <div
            role="group"
            aria-label="Choose AI provider"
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
            className="rounded-[var(--radius-sm)] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            style={{
              background: "var(--bg-grouped)",
              border: "1px solid var(--separator)",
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
                onGoToDeck?.();
              }}
              className="apple-btn apple-btn--prominent shrink-0"
              style={{ minHeight: "44px", padding: "0 14px", fontSize: "0.875rem" }}
            >
              Switch to DeepSeek and see trips
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSaveAndRefresh} className="space-y-5">
        {/* AI Keys */}
        <section aria-labelledby={`${sectionId}-ai-heading`}>
          <h2
            id={`${sectionId}-ai-heading`}
            className="px-3 pb-1.5 t-footnote font-semibold t-secondary"
          >
            AI Trip Ideas
          </h2>
          <div className="apple-card overflow-hidden min-[1080px]:grid min-[1080px]:grid-cols-2">
            {AI_KEY_FIELDS.map((cfg, idx) => renderKeyRow(cfg, idx))}
          </div>
          {movedNote && (
            <p role="status" className="px-3 pt-2 t-footnote" style={{ color: "var(--green-text)" }}>
              {movedNote}
            </p>
          )}
        </section>

        {/* Flight and Stay Keys */}
        <section aria-labelledby={`${sectionId}-travel-heading`}>
          <h2
            id={`${sectionId}-travel-heading`}
            className="px-3 pb-1.5 t-footnote font-semibold t-secondary"
          >
            More price sources · optional
          </h2>
          <div className="apple-card overflow-hidden">
            {TRAVEL_KEY_FIELDS.map((cfg, idx) => renderKeyRow(cfg, idx))}
          </div>
        </section>

        <KeySyncSwitch sync={keySync} />

        {/* Privacy Note */}
        <div
          className="rounded-[var(--radius-lg)] px-4 py-3 flex items-start gap-2.5"
          style={{
            background: "var(--bg-cell)",
            border: "1px solid var(--separator)",
          }}
        >
          <Lock
            className="h-4 w-4 shrink-0 mt-0.5 t-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
          <p className="t-caption-1 t-secondary leading-relaxed">
            {keySync.isOn
              ? `Your keys belong to ${accountEmail}. They are in this browser and, encrypted, in your Drift account.`
              : `A key stays in this browser and belongs to ${accountEmail}. On another device or in another browser you add it once more.`}{" "}
            Drift uses keys only for searches, the trip chat, booking links and key tests.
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

            {refreshedToast && onGoToDeck && (
              <button
                type="button"
                onClick={onGoToDeck}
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
                  Clear all your saved keys?
                </div>
                <p className="t-caption-1 t-secondary mt-0.5">
                  Removes Gemini, DeepSeek, SerpApi, SearchApi, and Apify keys
                  from this browser
                  {keySync.isOn ? ", your Drift account and your other devices" : ""}.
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
                    onSelectProvider("auto");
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

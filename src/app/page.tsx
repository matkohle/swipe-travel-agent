"use client";

import React, { useMemo, useState } from "react";
import { ItineraryCard, TripBrief } from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { AppShell } from "@/components/AppShell";
import { TripBriefForm } from "@/components/TripBriefForm";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { SavedTripsView } from "@/components/SavedTripsView";
import { TasteProfileView } from "@/components/TasteProfileView";
import { SettingsSheet } from "@/components/SettingsSheet";

export default function HomePage() {
  const {
    isHydrated,
    activeTab,
    setActiveTab,
    brief,
    hasCompletedOnboarding,
    tasteProfile,
    tasteInsights,
    savedTrips,
    deck,
    selectedProvider,
    setSelectedProvider,
    providerStatus,
    offlineDemo,
    setOfflineDemo,
    isLoading,
    isPrefetching,
    loadingStage,
    error,
    notice,
    lastPassPrompt,
    submitBrief,
    loadDemoBrief,
    swipeRight,
    swipeLeft,
    attachDislikeReason,
    dismissPassPrompt,
    removeSavedTrip,
    resetTaste,
    retryFetch,
    clearError,
  } = useTravelApp();

  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<{
    card: ItineraryCard;
    source: "discover" | "saved";
  } | null>(null);

  const providerLabel = useMemo(() => {
    if (offlineDemo) return "Offline Demo";
    if (!providerStatus) return "Auto";
    if (providerStatus.configured.length === 0) return "Demo Mode";
    if (selectedProvider === "gemini") return "Gemini";
    if (selectedProvider === "deepseek") return "DeepSeek";
    return "Auto";
  }, [offlineDemo, providerStatus, selectedProvider]);

  const openBriefEditor = () => {
    setIsSettingsOpen(false);
    setDetailTarget(null);
    setIsBriefModalOpen(true);
  };

  const openSettings = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    setIsSettingsOpen(true);
  };

  const openDetail = (card: ItineraryCard, source: "discover" | "saved") => {
    setIsBriefModalOpen(false);
    setIsSettingsOpen(false);
    setDetailTarget({ card, source });
  };

  const handleModalBriefSubmit = async (nextBrief: TripBrief) => {
    setIsBriefModalOpen(false);
    await submitBrief(nextBrief);
  };

  const handleModalLoadDemo = async () => {
    setIsBriefModalOpen(false);
    await loadDemoBrief();
  };

  if (!isHydrated) {
    return (
      <div
        className="flex min-h-dvh w-full items-center justify-center px-4"
        style={{ background: "var(--bg-grouped)", color: "var(--label)" }}
      >
        <div className="flex flex-col items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-[14px] shadow-sm"
            style={{
              background:
                "linear-gradient(155deg, #0A84FF 0%, #0071EC 55%, #0055C4 100%)",
            }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 64 64" className="h-7 w-7">
              <circle
                cx="32"
                cy="32"
                r="20"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.34"
                strokeWidth="2.5"
              />
              <g transform="translate(32 32) rotate(40)">
                <polygon points="0,-16 6,0 -6,0" fill="#FFFFFF" />
                <polygon
                  points="0,16 6,0 -6,0"
                  fill="#FFFFFF"
                  fillOpacity="0.46"
                />
                <circle cx="0" cy="0" r="2.2" fill="#0071EC" />
              </g>
            </svg>
          </div>
          <span className="t-footnote t-secondary">Loading Drift…</span>
        </div>
      </div>
    );
  }

  if (!hasCompletedOnboarding) {
    return (
      <TripBriefForm
        mode="onboarding"
        initialBrief={brief}
        isSubmitting={isLoading}
        onSubmit={submitBrief}
        onLoadDemo={loadDemoBrief}
      />
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        brief={brief}
        savedCount={savedTrips.length}
        isOfflineDemo={offlineDemo}
        apiNotice={notice}
        providerLabel={providerLabel}
        onOpenBriefEditor={openBriefEditor}
        onOpenSettings={openSettings}
      >
        {activeTab === "discover" && (
          <SwipeDeck
            deck={deck}
            isLoadingInitial={isLoading}
            isPrefetching={isPrefetching}
            loadingStage={loadingStage}
            error={error}
            lastPassPrompt={lastPassPrompt}
            isInteractive={
              !isBriefModalOpen && !isSettingsOpen && detailTarget === null
            }
            onSwipeRight={swipeRight}
            onSwipeLeft={swipeLeft}
            onSelectDislikeReason={attachDislikeReason}
            onDismissPassPrompt={dismissPassPrompt}
            onOpenDetails={(card) => openDetail(card, "discover")}
            onRetry={retryFetch}
            onClearError={clearError}
            onOpenBriefEditor={openBriefEditor}
            onEnableOfflineDemo={() => setOfflineDemo(true)}
          />
        )}

        {activeTab === "saved" && (
          <SavedTripsView
            savedTrips={savedTrips}
            onOpenDetails={(card) => openDetail(card, "saved")}
            onRemoveTrip={removeSavedTrip}
            onGoToDiscover={() => setActiveTab("discover")}
          />
        )}

        {activeTab === "taste" && (
          <TasteProfileView
            brief={brief}
            tasteProfile={tasteProfile}
            tasteInsights={tasteInsights}
            onEditBrief={openBriefEditor}
            onResetTaste={resetTaste}
          />
        )}
      </AppShell>

      {isBriefModalOpen && (
        <TripBriefForm
          key={`${brief.originIata}-${brief.totalBudget}-${brief.currency}-${brief.timeframeMode}-${brief.flexibleDays}-${brief.travelers}`}
          mode="modal"
          initialBrief={brief}
          isSubmitting={isLoading}
          onSubmit={handleModalBriefSubmit}
          onLoadDemo={handleModalLoadDemo}
          onClose={() => setIsBriefModalOpen(false)}
        />
      )}

      <ItineraryDetailSheet
        card={detailTarget?.card ?? null}
        source={detailTarget?.source ?? "discover"}
        onClose={() => setDetailTarget(null)}
        onPass={swipeLeft}
        onSave={swipeRight}
        onRemove={(card) => removeSavedTrip(card.id)}
      />

      <SettingsSheet
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        providerStatus={providerStatus}
        selectedProvider={selectedProvider}
        onSelectProvider={setSelectedProvider}
        isOfflineDemo={offlineDemo}
        onToggleOfflineDemo={setOfflineDemo}
      />
    </>
  );
}

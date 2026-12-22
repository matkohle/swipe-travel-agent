"use client";

import React, { useMemo, useState } from "react";
import { ItineraryCard, TripBrief } from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { DriftLogo } from "@/components/DriftLogo";
import { LandingPage } from "@/components/LandingPage";
import { AppShell } from "@/components/AppShell";
import { TripBriefForm } from "@/components/TripBriefForm";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { SavedTripsView } from "@/components/SavedTripsView";
import { TasteProfileView } from "@/components/TasteProfileView";
import { KeyVaultView } from "@/components/KeyVaultView";
import { SettingsSheet } from "@/components/SettingsSheet";

export default function HomePage() {
  const {
    isHydrated,
    activeTab,
    setActiveTab,
    authLoading,
    user,
    googleOAuthServerReady,
    serverGoogleClientId,
    callbackUrl,
    customGoogleClientId,
    setCustomGoogleClientId,
    authError,
    clearAuthError,
    signInWithGoogleCredential,
    signOut,
    brief,
    hasCompletedOnboarding,
    tasteProfile,
    tasteInsights,
    savedTrips,
    deck,
    selectedProvider,
    setSelectedProvider,
    providerStatus,
    apiKeys,
    saveApiKeys,
    clearApiKeys,
    testApiKey,
    hasAnyAiKey,
    hasLiveTravelEngine,
    diagnostics,
    refreshDeckWithCurrentKeys,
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
    clearNotice,
  } = useTravelApp();

  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<{
    card: ItineraryCard;
    source: "discover" | "saved";
  } | null>(null);

  const providerLabel = useMemo(() => {
    if (offlineDemo) return "Offline Demo";
    if (selectedProvider === "gemini") return "Gemini";
    if (selectedProvider === "deepseek") return "DeepSeek";
    if (apiKeys.geminiApiKey?.trim()) return "Gemini";
    if (apiKeys.deepseekApiKey?.trim()) return "DeepSeek";
    if (providerStatus?.configured.length) {
      return providerStatus.configured.includes("gemini")
        ? "Gemini"
        : "DeepSeek";
    }
    return "Demo Mode";
  }, [
    offlineDemo,
    selectedProvider,
    apiKeys.geminiApiKey,
    apiKeys.deepseekApiKey,
    providerStatus,
  ]);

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

  // Loading Splash while checking auth session & hydrating local preferences
  if (!isHydrated || authLoading) {
    return (
      <div
        className="hero-mesh flex min-h-dvh w-full items-center justify-center px-4"
        style={{ backgroundColor: "var(--bg-grouped)", color: "var(--label)" }}
      >
        <div className="flex flex-col items-center gap-3.5">
          <DriftLogo size="lg" pulse showWordmark={false} />
          <span className="t-footnote t-secondary font-medium">
            Loading Drift…
          </span>
        </div>
      </div>
    );
  }

  // Mandatory Google Mail Sign-In Gate
  if (!user) {
    return (
      <LandingPage
        googleOAuthServerReady={googleOAuthServerReady}
        serverGoogleClientId={serverGoogleClientId}
        callbackUrl={callbackUrl}
        customGoogleClientId={customGoogleClientId}
        onSetCustomGoogleClientId={setCustomGoogleClientId}
        authError={authError}
        onClearAuthError={clearAuthError}
        onSignInWithGoogleCredential={signInWithGoogleCredential}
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
        diagnostics={diagnostics}
        hasLiveTravelEngine={hasLiveTravelEngine}
        hasAnyAiKey={hasAnyAiKey}
        providerLabel={providerLabel}
        user={user}
        onOpenBriefEditor={openBriefEditor}
        onOpenSettings={openSettings}
        onSignOut={signOut}
        onClearNotice={clearNotice}
      >
        {activeTab === "discover" &&
          (!hasCompletedOnboarding ? (
            <TripBriefForm
              mode="onboarding"
              embedded
              initialBrief={brief}
              isSubmitting={isLoading}
              onSubmit={submitBrief}
              onLoadDemo={loadDemoBrief}
            />
          ) : (
            <SwipeDeck
              deck={deck}
              isLoadingInitial={isLoading}
              isPrefetching={isPrefetching}
              loadingStage={loadingStage}
              error={error}
              diagnostics={diagnostics}
              hasLiveTravelEngine={hasLiveTravelEngine}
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
              onOpenKeys={() => setActiveTab("keys")}
              onEnableOfflineDemo={() => setOfflineDemo(true)}
            />
          ))}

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

        {activeTab === "keys" && (
          <KeyVaultView
            apiKeys={apiKeys}
            providerStatus={providerStatus}
            selectedProvider={selectedProvider}
            diagnostics={diagnostics}
            hasAnyAiKey={hasAnyAiKey}
            hasLiveTravelEngine={hasLiveTravelEngine}
            onSelectProvider={setSelectedProvider}
            onSaveApiKeys={saveApiKeys}
            onClearApiKeys={clearApiKeys}
            onTestApiKey={testApiKey}
            onRefreshTrips={refreshDeckWithCurrentKeys}
            onGoToDiscover={() => setActiveTab("discover")}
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
        user={user}
        onSignOut={signOut}
        onOpenKeys={() => setActiveTab("keys")}
        apiKeys={apiKeys}
        providerStatus={providerStatus}
        selectedProvider={selectedProvider}
        onSelectProvider={setSelectedProvider}
        isOfflineDemo={offlineDemo}
        onToggleOfflineDemo={setOfflineDemo}
      />
    </>
  );
}

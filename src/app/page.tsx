"use client";

import React, { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { ItineraryCard, TripBrief } from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { DriftLogo } from "@/components/DriftLogo";
import { AdvancedHint } from "@/components/AdvancedHint";
import { AppShell } from "@/components/AppShell";
import { TripBriefForm } from "@/components/TripBriefForm";
import { DiscoverFeedView } from "@/components/DiscoverFeedView";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { StopoverView } from "@/components/StopoverView";
import { needsFlightKey } from "@/lib/stopover/flightKey";
import { useStopoverSearch } from "@/lib/stopover/useStopoverSearch";
import { SavedTripsView } from "@/components/SavedTripsView";
import { ProfileView } from "@/components/ProfileView";
import { VisitorDataOffer } from "@/components/VisitorDataOffer";

export default function HomePage() {
  const {
    isHydrated,
    activeTab,
    setActiveTab,
    profileSection,
    setProfileSection,
    openProfileSection,
    discoverFilter,
    setDiscoverFilter,
    discoverFeed,
    hasMoreDiscoverFeed,
    shuffleDiscoverFeed,
    loadMoreDiscoverFeed,
    resetDiscoverDismissed,
    saveFeedTrip,
    dismissFeedTrip,
    user,
    hasSession,
    googleOAuthServerReady,
    serverGoogleClientId,
    callbackUrl,
    customGoogleClientId,
    setCustomGoogleClientId,
    authError,
    clearAuthError,
    signInWithGoogleCredential,
    signOut,
    visitorData,
    addVisitorData,
    hasHiddenAccountTrips,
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
    deleteMyData,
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
    rememberStopoverRequest,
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
  const [isEditingSearch, setIsEditingSearch] = useState(false);
  const [searchMode, setSearchMode] = useState<"discover" | "stopover">(
    "discover"
  );
  const stopover = useStopoverSearch(apiKeys);
  const [detailTarget, setDetailTarget] = useState<{
    card: ItineraryCard;
    source: "discover" | "search" | "saved";
  } | null>(null);

  const [isOfferHidden, setIsOfferHidden] = useState(false);

  /** Nothing from one person's session may stay on screen for the next one. */
  const resetView = () => {
    stopover.reset();
    setSearchMode("discover");
    setIsEditingSearch(false);
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    setIsOfferHidden(false);
  };

  const handleSignOut = async () => {
    if (await signOut()) resetView();
    else setActiveTab("profile"); // where the reason is shown
  };

  const handleDeleteData = async () => {
    const isDeleted = await deleteMyData();
    if (isDeleted) resetView();
    return isDeleted;
  };

  const openBriefEditor = () => {
    setDetailTarget(null);
    setIsBriefModalOpen(true);
  };

  const openAdvanced = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    openProfileSection("advanced");
  };

  const openSettings = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    openProfileSection("settings");
  };

  const openDetail = (
    card: ItineraryCard,
    source: "discover" | "search" | "saved"
  ) => {
    setIsBriefModalOpen(false);
    setDetailTarget({ card, source });
  };

  const handleModalBriefSubmit = async (nextBrief: TripBrief) => {
    setIsBriefModalOpen(false);
    setIsEditingSearch(false);
    await submitBrief(nextBrief);
  };

  const handleModalLoadDemo = async () => {
    setIsBriefModalOpen(false);
    setIsEditingSearch(false);
    await loadDemoBrief();
  };

  // Shown until it is clear whose data to open
  if (!isHydrated) {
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

  /** The notice is about the swipe deck, so it only belongs next to it. */
  const isDeckTab = activeTab === "search" && searchMode === "discover";

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        brief={brief}
        savedCount={savedTrips.length}
        apiNotice={isDeckTab ? notice : null}
        diagnostics={isDeckTab ? diagnostics : null}
        user={user}
        onOpenBriefEditor={openBriefEditor}
        onOpenAdvanced={openAdvanced}
        onOpenSettings={openSettings}
        onSignOut={handleSignOut}
        onClearNotice={clearNotice}
      >
        {activeTab === "discover" && (
          <DiscoverFeedView
            cards={discoverFeed}
            activeFilter={discoverFilter}
            hasMore={hasMoreDiscoverFeed}
            savedTrips={savedTrips}
            tasteProfile={tasteProfile}
            onSelectFilter={setDiscoverFilter}
            onShuffle={shuffleDiscoverFeed}
            onLoadMore={loadMoreDiscoverFeed}
            onResetDismissed={resetDiscoverDismissed}
            onOpenDetails={(card) => openDetail(card, "discover")}
            onSaveTrip={saveFeedTrip}
            onDismissTrip={dismissFeedTrip}
            onGoToSearch={() => setActiveTab("search")}
          />
        )}

        {activeTab === "search" && (
          <div className="space-y-5">
            <div className="flex justify-center">
              <div
                className="apple-segmented"
                role="group"
                aria-label="Search type"
              >
                <button
                  type="button"
                  aria-pressed={searchMode === "discover"}
                  onClick={() => setSearchMode("discover")}
                  className="apple-segmented-btn"
                >
                  Discover
                </button>
                <button
                  type="button"
                  aria-pressed={searchMode === "stopover"}
                  onClick={() => setSearchMode("stopover")}
                  className="apple-segmented-btn"
                >
                  A to B with stopover
                </button>
              </div>
            </div>

            {searchMode === "stopover" ? (
              <StopoverView
                brief={brief}
                apiKeys={apiKeys}
                isOfflineDemo={offlineDemo}
                needsSetup={
                  !hasSession || needsFlightKey(apiKeys, providerStatus)
                }
                stopover={stopover}
                onRememberRequest={rememberStopoverRequest}
                onOpenAdvanced={openAdvanced}
              />
            ) : !hasCompletedOnboarding || isEditingSearch ? (
            <TripBriefForm
              mode="onboarding"
              embedded
              initialBrief={brief}
              isSubmitting={isLoading}
              onSubmit={async (nextBrief) => {
                setIsEditingSearch(false);
                await submitBrief(nextBrief);
              }}
              onLoadDemo={async () => {
                setIsEditingSearch(false);
                await loadDemoBrief();
              }}
            />
          ) : (
            <div className="space-y-4">
              <header className="px-1 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="t-large-title tracking-tight">Search</h1>
                  <p className="t-subhead t-secondary mt-0.5">
                    Trips ranked by your budget and taste. Prices are estimates
                    unless they are marked live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingSearch(true)}
                  className="apple-btn apple-btn--tinted text-[0.9375rem]"
                  style={{ padding: "0 14px" }}
                >
                  <SlidersHorizontal
                    className="h-4 w-4"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>Edit Inputs</span>
                </button>
              </header>

              <SwipeDeck
                deck={deck}
                isLoadingInitial={isLoading}
                isPrefetching={isPrefetching}
                loadingStage={loadingStage}
                error={error}
                diagnostics={diagnostics}
                hasLiveTravelEngine={hasLiveTravelEngine}
                lastPassPrompt={lastPassPrompt}
                isInteractive={!isBriefModalOpen && detailTarget === null}
                onSwipeRight={swipeRight}
                onSwipeLeft={swipeLeft}
                onSelectDislikeReason={attachDislikeReason}
                onDismissPassPrompt={dismissPassPrompt}
                onOpenDetails={(card) => openDetail(card, "search")}
                onRetry={retryFetch}
                onClearError={clearError}
                onOpenBriefEditor={() => setIsEditingSearch(true)}
                onOpenAdvanced={openAdvanced}
                onEnableOfflineDemo={() => setOfflineDemo(true)}
              />
            </div>
          )}
          </div>
        )}

        {activeTab === "saved" && (
          <SavedTripsView
            notice={
              visitorData && !isOfferHidden ? (
                <VisitorDataOffer
                  tripCount={visitorData.tripCount}
                  onAdd={addVisitorData}
                  onLater={() => setIsOfferHidden(true)}
                />
              ) : hasHiddenAccountTrips ? (
                <AdvancedHint onOpenAdvanced={openAdvanced}>
                  Trips saved with an account are in this browser; sign in under
                  Profile → Advanced to see them.
                </AdvancedHint>
              ) : null
            }
            savedTrips={savedTrips}
            onOpenDetails={(card) => openDetail(card, "saved")}
            onRemoveTrip={removeSavedTrip}
            onGoToDiscover={() => setActiveTab("discover")}
            onGoToSearch={() => setActiveTab("search")}
          />
        )}

        {activeTab === "profile" && (
          <ProfileView
            user={user}
            activeSection={profileSection}
            onSelectSection={setProfileSection}
            onSignOut={handleSignOut}
            onDeleteData={handleDeleteData}
            brief={brief}
            tasteProfile={tasteProfile}
            tasteInsights={tasteInsights}
            savedCount={savedTrips.length}
            onEditBrief={openBriefEditor}
            onResetTaste={resetTaste}
            advanced={{
              hasSession,
              hasHiddenAccountTrips,
              visitorData,
              onAddVisitorData: addVisitorData,
              isOfflineDemo: offlineDemo,
              onToggleOfflineDemo: setOfflineDemo,
              signIn: {
                googleOAuthServerReady,
                serverGoogleClientId,
                callbackUrl,
                customGoogleClientId,
                onSetCustomGoogleClientId: setCustomGoogleClientId,
                authError,
                onClearAuthError: clearAuthError,
                onSignInWithGoogleCredential: signInWithGoogleCredential,
              },
              keyVault: {
                apiKeys,
                providerStatus,
                selectedProvider,
                diagnostics,
                hasAnyAiKey,
                hasLiveTravelEngine,
                onSelectProvider: setSelectedProvider,
                onSaveApiKeys: saveApiKeys,
                onClearApiKeys: clearApiKeys,
                onTestApiKey: testApiKey,
                onRefreshTrips: refreshDeckWithCurrentKeys,
                onGoToDiscover: () => setActiveTab("search"),
              },
            }}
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
        apiKeys={apiKeys}
        canLookUpFares={hasSession}
        card={detailTarget?.card ?? null}
        source={detailTarget?.source ?? "discover"}
        onClose={() => setDetailTarget(null)}
        onPass={(card) => {
          if (detailTarget?.source === "discover") {
            dismissFeedTrip(card);
          } else {
            swipeLeft(card);
          }
        }}
        onSave={(card) => {
          if (detailTarget?.source === "discover") {
            saveFeedTrip(card);
          } else {
            swipeRight(card);
          }
        }}
        onRemove={(card) => removeSavedTrip(card.id)}
      />
    </>
  );
}

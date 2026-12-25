"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { ItineraryCard, TripBrief } from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { DriftLogo } from "@/components/DriftLogo";
import { KeySetupFlow } from "@/components/KeySetupFlow";
import { LandingPage } from "@/components/LandingPage";
import { AppShell } from "@/components/AppShell";
import { TripBriefForm } from "@/components/TripBriefForm";
import { DiscoverFeedView } from "@/components/DiscoverFeedView";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { LayoverView } from "@/components/LayoverView";
import { RevealSwitch } from "@/components/RevealSwitch";
import {
  SearchSummary,
  TripPreview,
  TripPreviewSkeleton,
  describeSearch,
} from "@/components/SearchDesk";
import { NOT_STORED_NOTE, SearchStart, SearchStatus } from "@/components/SearchStatus";
import { useIsWide } from "@/lib/browser/useIsWide";
import { useRevealChoice } from "@/lib/preferences/revealChoice";
import { VisitorDataOffer } from "@/components/VisitorDataOffer";
import { useBackToClose } from "@/components/useBackToClose";
import { FirstRound } from "@/components/together/FirstRound";
import { countriesToSkip } from "@/lib/preferences/beenThere";
import { rememberTheme } from "@/lib/preferences/theme";
import { forgetSentResults } from "@/lib/together/device";
import { SavedTripsView } from "@/components/SavedTripsView";
import { ProfileView } from "@/components/ProfileView";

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
    suggestedBrief,
    clearSuggestedBrief,
    hasSession,
    visitorData,
    addVisitorData,
    beenThere,
    toggleCountry,
    setOnlyNew,
    keepTrip,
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
    keySync,
    isKeySetupPending,
    finishKeySetup,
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
    rememberLayover,
    searchMode,
    setSearchMode,
    searchInfo,
    isSearchOutdated,
    isSearchStored,
    searchAgain,
    updateDeckTrip,
    markRevealed,
    keepLayover,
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
  const [isSwipingTogether, setIsSwipingTogether] = useState(false);
  const [isOfferHidden, setIsOfferHidden] = useState(false);
  // Dates from a shared round are offered in the search form.
  const editorBrief = suggestedBrief ?? brief;
  const isEditorOpen = isBriefModalOpen || suggestedBrief !== null;
  const closeEditor = () => {
    setIsBriefModalOpen(false);
    clearSuggestedBrief();
  };
  // Together, as one can open the other. The details take care of themselves.
  useBackToClose(user !== null && (isSwipingTogether || isEditorOpen), () => {
    setIsSwipingTogether(false);
    closeEditor();
  });
  const [openedTrip, setDetailTarget] = useState<{
    card: ItineraryCard;
    source: "discover" | "search" | "saved";
    withChat?: boolean;
    withReveal?: boolean;
  } | null>(null);
  const [isRevealOn, setIsRevealOn] = useRevealChoice();
  const isLayoverShown = activeTab === "search" && searchMode === "stopover";
  // Once opened it stays, so that its search goes on behind the other tabs.
  const [isLayoverOpen, setIsLayoverOpen] = useState(false);
  if (isLayoverShown && !isLayoverOpen) setIsLayoverOpen(true);

  // With the switch on, each suggestion in the search opens by itself: reveal, then details.
  const suggestion = deck[0];
  const isWide = useIsWide();
  const isWaitingForReveal =
    isRevealOn &&
    user !== null &&
    activeTab === "search" &&
    searchMode === "discover" &&
    hasCompletedOnboarding &&
    !isEditingSearch &&
    !isLoading &&
    !isEditorOpen &&
    !isSwipingTogether &&
    suggestion !== undefined &&
    !searchInfo?.revealed.includes(suggestion.id);
  const detailTarget =
    openedTrip ??
    (isWaitingForReveal
      ? { card: suggestion, source: "search" as const, withReveal: true, withChat: false }
      : null);
  const endReveal = () => {
    if (!detailTarget) return;
    markRevealed(detailTarget.card.id);
    setDetailTarget({ ...detailTarget, withReveal: false });
  };

  const providerLabel = useMemo(() => {
    if (offlineDemo) return "Own list";
    if (selectedProvider === "gemini") return "Gemini";
    if (selectedProvider === "deepseek") return "DeepSeek";
    if (apiKeys.geminiApiKey?.trim()) return "Gemini";
    if (apiKeys.deepseekApiKey?.trim()) return "DeepSeek";
    if (providerStatus?.configured.length) {
      return providerStatus.configured.includes("gemini")
        ? "Gemini"
        : "DeepSeek";
    }
    return "Own list";
  }, [
    offlineDemo,
    selectedProvider,
    apiKeys.geminiApiKey,
    apiKeys.deepseekApiKey,
    providerStatus,
  ]);

  /** Nothing from one person's session may stay on screen for the next one. */
  const resetView = () => {
    setIsSwipingTogether(false);
    setIsOfferHidden(false);
    clearSuggestedBrief();
    setIsLayoverOpen(false);
    setIsEditingSearch(false);
    setIsBriefModalOpen(false);
    setDetailTarget(null);
  };

  const handleSignOut = async () => {
    if (await signOut()) resetView();
  };

  const handleDeleteAccount = async () => {
    const isDeleted = await deleteMyData();
    if (isDeleted) {
      forgetSentResults();
      rememberTheme("system");
      document.documentElement.removeAttribute("data-theme");
      resetView();
    }
    return isDeleted;
  };

  const openBriefEditor = () => {
    setDetailTarget(null);
    setIsBriefModalOpen(true);
  };

  const openKeys = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    openProfileSection("keys");
  };

  const openSettings = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    openProfileSection("settings");
  };

  const openDetail = (
    card: ItineraryCard,
    source: "discover" | "search" | "saved",
    withChat = false
  ) => {
    setIsBriefModalOpen(false);
    setDetailTarget({ card, source, withChat });
  };

  const handleModalBriefSubmit = async (nextBrief: TripBrief) => {
    closeEditor();
    setIsEditingSearch(false);
    setSearchMode("discover");
    await submitBrief(nextBrief);
  };

  // Loading Splash while checking auth session & hydrating local preferences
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

  if (isKeySetupPending && !providerStatus?.configured.length) {
    return (
      <KeySetupFlow
        apiKeys={apiKeys}
        onTestApiKey={testApiKey}
        onSaveApiKeys={saveApiKeys}
        keySync={keySync}
        onFinish={finishKeySetup}
      />
    );
  }

  return (
    <>
      {/* Out of reach while something lies over it. */}
      <div
        className="contents"
        inert={isSwipingTogether || isEditorOpen || detailTarget !== null}
      >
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
        onOpenKeys={openKeys}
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
          <div className="relative space-y-5">
            <div className="flex flex-wrap items-center justify-center gap-2.5 min-[1080px]:absolute min-[1080px]:right-0 min-[1080px]:top-0 min-[1080px]:z-20">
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
                  Layover
                </button>
              </div>
              <RevealSwitch isOn={isRevealOn} onChange={setIsRevealOn} />
            </div>

            {searchMode === "stopover" ? null : !hasCompletedOnboarding || isEditingSearch ? (
            <>
            {isEditingSearch && (
              <button
                type="button"
                onClick={() => setIsEditingSearch(false)}
                className="apple-btn apple-btn--tinted mx-auto w-full max-w-[640px] text-[0.9375rem]"
                style={{ display: "flex" }}
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Back without a new search
              </button>
            )}
            <TripBriefForm
              mode="onboarding"
              embedded
              initialBrief={brief}
              isSubmitting={isLoading}
              onSubmit={async (nextBrief) => {
                setIsEditingSearch(false);
                // The button is at the end of the form, what comes next is at the top.
                window.scrollTo(0, 0);
                await submitBrief(nextBrief);
              }}
            />
            </>
          ) : (
            <div className="space-y-4">
              <header className="px-1 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="t-large-title tracking-tight">{hasAnyAiKey ? "AI Search" : "Search"}</h1>
                  <p className="t-subhead t-secondary mt-0.5">
                    {hasAnyAiKey
                      ? "Your AI looks for places, Drift checks the real prices."
                      : "Trips near your budget, with real flight and hotel prices."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingSearch(true)}
                  className="apple-btn apple-btn--tinted text-[0.9375rem] min-[1080px]:!hidden"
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

              <div className="min-[1080px]:grid min-[1080px]:grid-cols-[minmax(230px,280px)_minmax(400px,540px)_minmax(320px,1fr)] min-[1080px]:items-start min-[1080px]:gap-5">
              {isWide && (
                <div className="sticky top-[88px]">
                  <SearchSummary
                    brief={brief}
                    upNext={isRevealOn ? [] : deck.slice(1, 4)}
                    onEdit={() => setIsEditingSearch(true)}
                    onOpenDetails={(card) => openDetail(card, "search")}
                  />
                </div>
              )}
              {/* Above its neighbours, as the card is dragged over them. */}
              <div className="relative z-10 space-y-4 min-[1080px]:sticky min-[1080px]:top-[88px]">
              {searchInfo?.searchedAt && (deck.length > 0 || !isLoading) && (
                <div className="mx-auto max-w-[540px]">
                  <SearchStatus
                    inputs={describeSearch(searchInfo.brief)}
                    searchedAt={searchInfo.searchedAt}
                    isSearching={isLoading}
                    notes={[
                      searchInfo.isInterrupted && "The last search for new trips did not finish.",
                      isSearchOutdated && "Your settings have changed since this search.",
                      !isSearchStored && NOT_STORED_NOTE,
                    ]}
                    onSearch={() => void searchAgain()}
                  />
                </div>
              )}
              {deck.length === 0 && !isLoading && !error && !searchInfo?.searchedAt ? (
                <SearchStart
                  isInterrupted={searchInfo?.isInterrupted ?? false}
                  inputs={describeSearch(brief)}
                  onSearch={() => void searchAgain()}
                  onEdit={() => setIsEditingSearch(true)}
                />
              ) : (
              <SwipeDeck
                hasDetailsBeside={isWide}
                deck={deck}
                isLoadingInitial={isLoading}
                isPrefetching={isPrefetching}
                loadingStage={loadingStage}
                error={error}
                diagnostics={diagnostics}
                hasAiKey={hasAnyAiKey}
                lastPassPrompt={lastPassPrompt}
                isInteractive={!isEditorOpen && detailTarget === null && !isSwipingTogether}
                onSwipeRight={swipeRight}
                onSwipeLeft={swipeLeft}
                onSelectDislikeReason={attachDislikeReason}
                onDismissPassPrompt={dismissPassPrompt}
                onOpenDetails={(card) => openDetail(card, "search")}
                onAsk={(card) => openDetail(card, "search", true)}
                onRetry={retryFetch}
                onClearError={clearError}
                onOpenBriefEditor={() => setIsEditingSearch(true)}
                onOpenKeys={openKeys}
                onEnableOfflineDemo={() => {
                  setOfflineDemo(true);
                  void searchAgain();
                }}
              />
              )}
              </div>
              {isWide && isLoading && !suggestion && <TripPreviewSkeleton />}
              {isWide && suggestion && (
                <TripPreview
                  key={suggestion.id}
                  card={suggestion}
                  onOpenDetails={() => openDetail(suggestion, "search")}
                  onAsk={() => openDetail(suggestion, "search", true)}
                />
              )}
              </div>
            </div>
          )}
          </div>
        )}

        {isLayoverOpen && (
          <div hidden={!isLayoverShown} className="mt-5">
            <LayoverView
              key={user.email}
              brief={brief}
              accountEmail={user.email}
              isShown={isLayoverShown}
              isOffline={offlineDemo}
              isRevealOn={isRevealOn}
              onRemember={rememberLayover}
              onSave={keepLayover}
            />
          </div>
        )}

        {activeTab === "saved" && (
          <SavedTripsView
            savedTrips={savedTrips}
            onOpenDetails={(card) => openDetail(card, "saved")}
            onAsk={(card) => openDetail(card, "saved", true)}
            onRemoveTrip={removeSavedTrip}
            onGoToDiscover={() => setActiveTab("discover")}
            onGoToSearch={() => setActiveTab("search")}
            onSwipeTogether={() => setIsSwipingTogether(true)}
            notice={
              visitorData && !isOfferHidden ? (
                <VisitorDataOffer
                  tripCount={visitorData.tripCount}
                  hasCountries={visitorData.hasCountries}
                  onAdd={addVisitorData}
                  onLater={() => setIsOfferHidden(true)}
                />
              ) : null
            }
          />
        )}

        {activeTab === "profile" && (
          <ProfileView
            user={user}
            activeSection={profileSection}
            onSelectSection={setProfileSection}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            beenThere={beenThere}
            onToggleCountry={toggleCountry}
            onSetOnlyNew={setOnlyNew}
            tasteProfile={tasteProfile}
            tasteInsights={tasteInsights}
            savedCount={savedTrips.length}
            onResetTaste={resetTaste}
            apiKeys={apiKeys}
            providerStatus={providerStatus}
            selectedProvider={selectedProvider}
            diagnostics={diagnostics}
            hasAnyAiKey={hasAnyAiKey}
            hasLiveTravelEngine={hasLiveTravelEngine}
            onSelectProvider={setSelectedProvider}
            onSaveApiKeys={saveApiKeys}
            onClearApiKeys={clearApiKeys}
            keySync={keySync}
            onTestApiKey={testApiKey}
            onRefreshTrips={refreshDeckWithCurrentKeys}
            onGoToSearch={() => setActiveTab("search")}
            isOfflineDemo={offlineDemo}
            onToggleOfflineDemo={setOfflineDemo}
          />
        )}
      </AppShell>
      </div>

      {isSwipingTogether && (
        <FirstRound
          brief={brief}
          hasSearch={hasCompletedOnboarding}
          savedTrips={savedTrips}
          taste={tasteProfile}
          excludeCountries={countriesToSkip(beenThere)}
          onClose={() => setIsSwipingTogether(false)}
          onChangeSearch={() => {
            setIsSwipingTogether(false);
            openBriefEditor();
          }}
        />
      )}

      {isEditorOpen && (
        <TripBriefForm
          mode="modal"
          initialBrief={editorBrief}
          isSubmitting={isLoading}
          onSubmit={handleModalBriefSubmit}
          onClose={closeEditor}
        />
      )}

      <ItineraryDetailSheet
        apiKeys={apiKeys}
        card={detailTarget?.card ?? null}
        source={detailTarget?.source ?? "discover"}
        provider={selectedProvider}
        hasAiKey={hasAnyAiKey}
        canCheckPrices={hasSession && !offlineDemo}
        accountEmail={user.email}
        onUpdate={(card) => {
          if (detailTarget) setDetailTarget({ ...detailTarget, card });
          if (detailTarget?.source === "saved") keepTrip(card);
          if (detailTarget?.source === "search") updateDeckTrip(card);
        }}
        onOpenKeys={openKeys}
        startsWithChat={detailTarget?.withChat}
        startsWithReveal={detailTarget?.withReveal}
        onRevealEnd={endReveal}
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

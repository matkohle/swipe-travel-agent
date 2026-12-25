"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { ItineraryCard, TripBrief } from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { DriftLogo } from "@/components/DriftLogo";
import { KeySetupFlow } from "@/components/KeySetupFlow";
import { LandingPage } from "@/components/LandingPage";
import { AppShell } from "@/components/AppShell";
import { TopBar, type NavId, type TopBarProps } from "@/components/TopBar";
import { TripBriefForm } from "@/components/TripBriefForm";
import { DiscoverFeedView, LookSwitch } from "@/components/DiscoverFeedView";
import type { DiscoverLook, FeedInputs } from "@/components/discover/shared";
import { NEW_CONVERSATION, TripChat, type Conversation } from "@/components/TripChat";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { LayoverView, type LayoverRoute } from "@/components/LayoverView";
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
    discoverSeed,
    feedTaste,
    hiddenFeedPlaces,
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
  const [discoverLook, setDiscoverLook] = useState<DiscoverLook>("photos");
  /** Trips from Discover with real prices or changes from the chat, by their id. */
  const [changedTrips, setChangedTrips] = useState<Record<string, ItineraryCard>>({});
  const [conversations, setConversations] = useState<Record<string, Conversation>>({});
  /** A trip somebody wants to make a stop on. Counted, so that the same one can come twice. */
  const [layoverRoute, setLayoverRoute] = useState<(LayoverRoute & { count: number }) | null>(null);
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

  const feedInputs = useMemo<FeedInputs>(
    () => ({
      brief,
      tasteProfile: feedTaste,
      excludeDestinations: hiddenFeedPlaces,
      excludeCountries: countriesToSkip(beenThere),
      seed: discoverSeed,
    }),
    [beenThere, brief, discoverSeed, feedTaste, hiddenFeedPlaces]
  );
  const withChanges = useCallback(
    (card: ItineraryCard) => {
      const changed = changedTrips[card.id];
      // Prices for other people or in another currency say nothing about this trip.
      const isSameParty =
        changed?.travelers === card.travelers && changed.currency === card.currency;
      return isSameParty ? changed : card;
    },
    [changedTrips]
  );
  const changeFeedTrip = (card: ItineraryCard) => {
    setChangedTrips((trips) => ({ ...trips, [card.id]: card }));
    if (savedTrips.some(({ id }) => id === card.id)) keepTrip(card);
  };
  const converse = (id: string, update: (now: Conversation) => Conversation) =>
    setConversations((all) => ({ ...all, [id]: update(all[id] ?? NEW_CONVERSATION) }));
  const isSaved = (card: ItineraryCard) =>
    savedTrips.some(({ destinationIata }) => destinationIata === card.destinationIata);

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
    setChangedTrips({});
    setConversations({});
    setLayoverRoute(null);
    setDiscoverLook("photos");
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

  const goTo = (id: NavId) => {
    setDetailTarget(null);
    if (id === "layover" || id === "search") {
      setSearchMode(id === "layover" ? "stopover" : "discover");
      setActiveTab("search");
    } else {
      setActiveTab(id);
    }
    window.scrollTo(0, 0);
  };

  const findStop = (card: ItineraryCard) => {
    setLayoverRoute((before) => ({
      originIata: card.flight.originIata,
      destinationIata: card.destinationIata,
      travelers: card.travelers,
      count: (before?.count ?? 0) + 1,
    }));
    goTo("layover");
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
        brief={brief}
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

  const bar: TopBarProps = {
    active: isLayoverShown ? "layover" : activeTab,
    onSelect: goTo,
    user,
    brief,
    savedCount: savedTrips.length,
    isOfflineDemo: offlineDemo,
    hasLiveTravelEngine,
    hasAnyAiKey,
    providerLabel,
    onOpenBriefEditor: openBriefEditor,
    onOpenKeys: openKeys,
    onOpenSettings: openSettings,
    onSignOut: handleSignOut,
  };
  const isFeedShown = activeTab === "discover" && discoverFeed.length > 0;
  const look = !isFeedShown
    ? "page"
    : discoverLook === "map"
      ? "map"
      : isWide
        ? "photo"
        : "page";
  const chatProps = { apiKeys, provider: selectedProvider, hasAiKey: hasAnyAiKey };

  return (
    <>
      {/* Out of reach while something lies over it. */}
      <div
        className="contents"
        inert={isSwipingTogether || isEditorOpen || detailTarget !== null}
      >
      <AppShell
        bar={bar}
        look={look}
        barExtra={
          isFeedShown && isWide ? (
            <LookSwitch look={discoverLook} onChange={setDiscoverLook} />
          ) : undefined
        }
        apiNotice={notice}
        diagnostics={diagnostics}
        onClearNotice={clearNotice}
      >
        {activeTab === "discover" && (
          <DiscoverFeedView
            look={discoverLook}
            onChangeLook={setDiscoverLook}
            isWide={isWide}
            cards={discoverFeed.map(withChanges)}
            inputs={feedInputs}
            withChanges={withChanges}
            activeFilter={discoverFilter}
            hasMore={hasMoreDiscoverFeed}
            actions={{
              isSaved,
              onOpen: (card, withChat) => openDetail(card, "discover", withChat),
              onSave: saveFeedTrip,
              onDismiss: dismissFeedTrip,
            }}
            isSearchInterrupted={searchInfo?.isInterrupted ?? false}
            onContinueSearch={() => {
              goTo("search");
              void searchAgain();
            }}
            onSelectFilter={setDiscoverFilter}
            onShuffle={shuffleDiscoverFeed}
            onLoadMore={loadMoreDiscoverFeed}
            onResetDismissed={resetDiscoverDismissed}
            onOpenBriefEditor={openBriefEditor}
            onGoToSearch={() => goTo("search")}
            renderChat={(card) => (
              <TripChat
                key={card.id}
                card={card}
                conversation={conversations[card.id] ?? NEW_CONVERSATION}
                onConversation={(update) => converse(card.id, update)}
                {...chatProps}
                onChangeTrip={changeFeedTrip}
                onFindStop={() => findStop(card)}
                onOpenKeys={openKeys}
              />
            )}
          />
        )}

        {activeTab === "search" && (
          <div className="space-y-5">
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
              <header className="flex items-center justify-between gap-2.5">
                <div className="hidden min-[1080px]:block">
                  <h1 className="t-large-title">Search</h1>
                  <p className="t-subhead t-secondary mt-0.5">
                    {hasAnyAiKey
                      ? "Your AI looks for places, Drift checks the real prices."
                      : "Trips near your budget, with real flight and hotel prices."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingSearch(true)}
                  aria-label={`Edit your search: ${describeSearch(brief)}`}
                  className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-full pl-4.5 pr-4 text-left shadow-[0_4px_16px_rgba(21,24,31,0.1)] cursor-pointer min-[1080px]:!hidden"
                  style={{ background: "var(--bg-cell)", border: "1px solid var(--separator)" }}
                >
                  <SlidersHorizontal
                    className="h-5 w-5 shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 t-subhead font-medium truncate">
                    {describeSearch(brief)}
                  </span>
                </button>
                <RevealSwitch isShort isOn={isRevealOn} onChange={setIsRevealOn} />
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
                    inputs={isSearchOutdated && describeSearch(searchInfo.brief)}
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
          <div hidden={!isLayoverShown}>
            <LayoverView
              key={`${user.email}-${layoverRoute?.count ?? 0}`}
              brief={brief}
              route={layoverRoute}
              accountEmail={user.email}
              isShown={isLayoverShown}
              isOffline={offlineDemo}
              isRevealOn={isRevealOn}
              revealSwitch={<RevealSwitch isOn={isRevealOn} onChange={setIsRevealOn} />}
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
            onGoToDiscover={() => goTo("discover")}
            onGoToSearch={() => goTo("search")}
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
            onGoToSearch={() => goTo("search")}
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
        {...chatProps}
        card={detailTarget?.card ?? null}
        source={detailTarget?.source ?? "discover"}
        topBar={<TopBar {...bar} look="photo" />}
        isSaved={detailTarget !== null && isSaved(detailTarget.card)}
        conversation={detailTarget ? conversations[detailTarget.card.id] : undefined}
        onConversation={(update) => {
          if (detailTarget) converse(detailTarget.card.id, update);
        }}
        onFindStop={findStop}
        canCheckPrices={hasSession && !offlineDemo}
        accountEmail={user.email}
        onUpdate={(card) => {
          if (detailTarget) setDetailTarget({ ...detailTarget, card });
          if (detailTarget?.source === "discover") changeFeedTrip(card);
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

"use client";

import React, { useEffect, useState } from "react";
import { useMotionValue } from "framer-motion";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import {
  DISLIKE_REASON_LABELS,
  DislikeReasonSchema,
  TRIP_KIND_LABELS,
  type ItineraryCard,
  type TripBrief,
} from "@/types/travel";
import { useTravelApp } from "@/lib/preferences/useTravelApp";
import { describeWhen } from "@/lib/preferences/tripDates";
import { DEFAULT_ROOM_COLOR, START_COLORS, placeColor } from "@/lib/constants/images";
import { DriftLogo } from "@/components/DriftLogo";
import { AdvancedHint } from "@/components/AdvancedHint";
import { AppShell } from "@/components/AppShell";
import { StartFlow, type StartStep } from "@/components/StartFlow";
import { TripBriefForm } from "@/components/TripBriefForm";
import { SwipeDeck } from "@/components/SwipeDeck";
import { ItineraryDetailSheet } from "@/components/ItineraryDetailSheet";
import { StopoverView } from "@/components/StopoverView";
import { needsFlightKey } from "@/lib/stopover/flightKey";
import { useStopoverSearch } from "@/lib/stopover/useStopoverSearch";
import { SavedTripsView } from "@/components/SavedTripsView";
import { ProfileView } from "@/components/ProfileView";
import { VisitorDataOffer } from "@/components/VisitorDataOffer";
import { useBackToClose } from "@/components/useBackToClose";
import { FirstRound } from "@/components/together/FirstRound";
import { forgetSentResults } from "@/lib/together/device";
import { rememberTheme } from "@/lib/preferences/theme";
import { countriesToSkip } from "@/lib/preferences/beenThere";

function describeSearch(brief: TripBrief): string {
  const kinds = brief.tripKinds.map((kind) => TRIP_KIND_LABELS[kind].toLowerCase());
  return [
    brief.originCity,
    describeWhen(brief),
    kinds.length > 0 ? kinds.join(" + ") : "anything",
  ].join(", ");
}

export default function HomePage() {
  const {
    isHydrated,
    suggestedBrief,
    clearSuggestedBrief,
    activeTab,
    setActiveTab,
    profileSection,
    setProfileSection,
    openProfileSection,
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
    beenThere,
    toggleCountry,
    setOnlyNew,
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
    swipeRight,
    swipeLeft,
    attachDislikeReason,
    undoSwipe,
    canUndo,
    restartDeck,
    lastProviderUsed,
    removeSavedTrip,
    resetTaste,
    retryFetch,
    clearError,
    clearNotice,
  } = useTravelApp();

  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [chosenStep, setStartStep] = useState<StartStep | null>(null);
  /** Says for a moment that a reason was taken in. */
  const [noted, setNoted] = useState("");
  useEffect(() => {
    if (!noted) return;
    const timer = window.setTimeout(() => setNoted(""), 2000);
    return () => window.clearTimeout(timer);
  }, [noted]);
  /** What was chosen in the start flow so far. */
  const [startBrief, setStartBrief] = useState<TripBrief | null>(null);
  const drift = useMotionValue(0);
  const stopover = useStopoverSearch(apiKeys);
  const [detailTarget, setDetailTarget] = useState<{
    card: ItineraryCard;
    source: "deck" | "saved";
  } | null>(null);

  const [isOfferHidden, setIsOfferHidden] = useState(false);
  const [isSwipingTogether, setIsSwipingTogether] = useState(false);
  // Dates from a shared round wait in the start flow, or in the search for a returning person.
  // Someone who said their city in a shared round is not asked for it again.
  const startStep: StartStep =
    chosenStep ??
    (suggestedBrief && suggestedBrief.originIata !== brief.originIata ? 2 : 0);
  const editorBrief = startBrief ?? suggestedBrief ?? brief;
  const isEditorOpen = isBriefModalOpen || (suggestedBrief !== null && hasCompletedOnboarding);
  const closeEditor = () => {
    setIsBriefModalOpen(false);
    clearSuggestedBrief();
  };
  // Together, as one can open the other. The details take care of themselves.
  useBackToClose(isSwipingTogether || isEditorOpen, () => {
    setIsSwipingTogether(false);
    closeEditor();
  });

  /** Nothing from one person's session may stay on screen for the next one. */
  const resetView = () => {
    stopover.reset();
    setStartStep(0);
    setStartBrief(null);
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    setIsOfferHidden(false);
    setIsSwipingTogether(false);
    clearSuggestedBrief();
  };

  const handleSignOut = async () => {
    if (await signOut()) resetView();
    else setActiveTab("profile"); // where the reason is shown
  };

  const handleDeleteData = async () => {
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

  const openAdvanced = () => {
    setIsBriefModalOpen(false);
    setDetailTarget(null);
    openProfileSection("advanced");
  };

  const openDetail = (
    card: ItineraryCard,
    source: "deck" | "saved"
  ) => {
    setIsBriefModalOpen(false);
    setDetailTarget({ card, source });
  };

  const handleBriefSubmit = async (nextBrief: TripBrief, onlyNew?: boolean) => {
    setIsBriefModalOpen(false);
    setStartBrief(null);
    clearSuggestedBrief();
    await submitBrief(nextBrief, onlyNew);
  };

  // Shown until it is clear whose data to open
  if (!isHydrated) {
    return (
      <div
        className="flex min-h-dvh w-full items-center justify-center"
        role="status"
        aria-label="Loading Drift"
      >
        <DriftLogo size={56} />
      </div>
    );
  }

  const isDeckTab = activeTab === "deck";
  const isStarting = isDeckTab && !hasCompletedOnboarding;
  const [topCard, nextCard] = deck;
  const deckColor = topCard ? placeColor(topCard) : DEFAULT_ROOM_COLOR;
  const roomColor = isStarting ? START_COLORS[startStep] : deckColor;
  const room = isDeckTab
    ? {
        place: roomColor,
        next: !isStarting && nextCard ? placeColor(nextCard) : roomColor,
      }
    : null;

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
        savedCount={savedTrips.length}
        room={room}
        drift={drift}
        isOneScreen={isDeckTab}
        headerAction={
          isDeckTab && !isStarting ? (
            <button
              type="button"
              onClick={openBriefEditor}
              aria-label={`Change the search: ${describeSearch(brief)}`}
              className="flex min-h-[48px] min-w-0 items-center gap-2 t-subhead font-medium cursor-pointer"
            >
              <span className="truncate">{describeSearch(brief)}</span>
              <SlidersHorizontal
                className="h-[18px] w-[18px] shrink-0"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </button>
          ) : null
        }
        headerNote={
          isDeckTab && lastPassPrompt ? (
            <div
              role="group"
              aria-label={`Why not ${lastPassPrompt.card.destinationCity}? Optional.`}
              className="flex w-full min-w-0 items-center gap-4 min-[900px]:w-auto"
            >
              <p className="truncate t-subhead font-semibold">
                Why not {lastPassPrompt.card.destinationCity}?
              </p>
              {/* On a phone the answers lie over the photo, so that the card does not move. */}
              <div className="flex justify-between gap-1.5 max-[899px]:absolute max-[899px]:inset-x-0 max-[899px]:top-full max-[899px]:z-20 max-[899px]:px-4 max-[899px]:pt-2">
              {DislikeReasonSchema.options.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    attachDislikeReason(reason);
                    setNoted(
                      `Noted. ${lastPassPrompt.card.destinationCity}: ${DISLIKE_REASON_LABELS[reason].toLowerCase()}.`
                    );
                  }}
                  className="min-h-[44px] flex-auto whitespace-nowrap rounded-[var(--radius-sm)] px-2 t-footnote font-semibold cursor-pointer min-[900px]:px-3"
                  style={{ background: "var(--action)", color: "var(--on-action)" }}
                >
                  {DISLIKE_REASON_LABELS[reason]}
                </button>
              ))}
              </div>
            </div>
          ) : isDeckTab && noted ? (
            <p role="status" className="w-full truncate t-subhead font-semibold min-[900px]:w-auto">
              {noted}
            </p>
          ) : null
        }
      >
        {isStarting && (
          <StartFlow
            brief={editorBrief}
            step={startStep}
            onStep={setStartStep}
            onChange={setStartBrief}
            onDone={handleBriefSubmit}
            onEditExtras={openBriefEditor}
          />
        )}

        {isDeckTab && !isStarting && (
          <SwipeDeck
            deck={deck}
            brief={brief}
            tasteProfile={tasteProfile}
            savedCount={savedTrips.length}
            isLoading={isLoading || isPrefetching}
            loadingStage={loadingStage}
            error={error}
            notice={diagnostics?.warningDetail ?? notice}
            isBuiltIn={lastProviderUsed === "demo"}
            canUndo={canUndo}
            isInteractive={!isEditorOpen && detailTarget === null && !isSwipingTogether}
            drift={drift}
            onSwipeRight={swipeRight}
            onSwipeLeft={swipeLeft}
            onUndo={undoSwipe}
            onOpenDetails={(card) => openDetail(card, "deck")}
            onRetry={retryFetch}
            onUseBuiltIn={() => {
              clearError();
              setOfflineDemo(true);
            }}
            onRestart={restartDeck}
            onEditBrief={openBriefEditor}
            hasHiddenPlaces={beenThere.onlyNew && beenThere.countries.length > 0}
            onShowAllPlaces={() => setOnlyNew(false)}
            onOpenSaved={() => setActiveTab("saved")}
            onSwipeTogether={() => setIsSwipingTogether(true)}
            onDismissNotice={clearNotice}
          />
        )}

        {activeTab === "stopover" && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setActiveTab("deck")}
              className="flex min-h-[44px] items-center gap-1.5 t-subhead font-semibold cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
              Back to the trips
            </button>
            <StopoverView
              brief={brief}
              apiKeys={apiKeys}
              isOfflineDemo={offlineDemo}
              needsSetup={!hasSession || needsFlightKey(apiKeys, providerStatus)}
              stopover={stopover}
              onRememberRequest={rememberStopoverRequest}
              onOpenAdvanced={openAdvanced}
            />
          </div>
        )}

        {activeTab === "saved" && (
          <SavedTripsView
            notice={
              visitorData && !isOfferHidden ? (
                <VisitorDataOffer
                  tripCount={visitorData.tripCount}
                  hasCountries={visitorData.hasCountries}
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
            onGoToDeck={() => setActiveTab("deck")}
            onSwipeTogether={() => setIsSwipingTogether(true)}
          />
        )}

        {activeTab === "profile" && (
          <ProfileView
            user={user}
            activeSection={profileSection}
            onSelectSection={setProfileSection}
            onSignOut={handleSignOut}
            onDeleteData={handleDeleteData}
            tasteProfile={tasteProfile}
            tasteInsights={tasteInsights}
            savedCount={savedTrips.length}
            beenThere={beenThere}
            onToggleCountry={toggleCountry}
            onSetOnlyNew={setOnlyNew}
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
                onGoToDeck: () => setActiveTab("deck"),
              },
            }}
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
            setActiveTab("deck");
            if (hasCompletedOnboarding) openBriefEditor();
          }}
        />
      )}

      {isEditorOpen && (
        <TripBriefForm
          initialBrief={editorBrief}
          initialOnlyNew={beenThere.onlyNew}
          hasMarkedCountries={beenThere.countries.length > 0}
          onSubmit={handleBriefSubmit}
          onClose={closeEditor}
          onOpenStopover={() => {
            setIsBriefModalOpen(false);
            setActiveTab("stopover");
          }}
        />
      )}

      <ItineraryDetailSheet
        apiKeys={apiKeys}
        canLookUpFares={hasSession}
        card={detailTarget?.card ?? null}
        source={detailTarget?.source ?? "deck"}
        onClose={() => setDetailTarget(null)}
        onPass={swipeLeft}
        onSave={swipeRight}
        onRemove={(card) => removeSavedTrip(card.id)}
      />
    </>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  PanInfo,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import {
  Compass,
  Eye,
  Heart,
  KeyRound,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import {
  DISLIKE_REASON_LABELS,
  DislikeReason,
  ItineraryCard,
  ItineraryDiagnostics,
} from "@/types/travel";
import { ItineraryCardView } from "@/components/ItineraryCardView";

interface SwipeDeckProps {
  /** A panel next to the deck shows the details, so the card leaves them out. */
  hasDetailsBeside?: boolean;
  deck: ItineraryCard[];
  isLoadingInitial: boolean;
  isPrefetching: boolean;
  loadingStage: string;
  error: string | null;
  diagnostics?: ItineraryDiagnostics | null;
  hasAiKey: boolean;
  lastPassPrompt: { card: ItineraryCard } | null;
  isInteractive: boolean;
  onSwipeRight: (card: ItineraryCard) => void;
  onSwipeLeft: (card: ItineraryCard) => void;
  onSelectDislikeReason: (reason: DislikeReason) => void;
  onDismissPassPrompt: () => void;
  onOpenDetails: (card: ItineraryCard) => void;
  onAsk: (card: ItineraryCard) => void;
  onRetry: () => void;
  onClearError: () => void;
  onOpenBriefEditor: () => void;
  onOpenKeys?: () => void;
  onEnableOfflineDemo: () => void;
}

const DISLIKE_REASONS: DislikeReason[] = [
  "too-far",
  "too-pricey",
  "been-there",
  "not-my-vibe",
];

const LIVE_LOADING_STAGES = [
  "Querying live flights...",
  "Fetching exact stays & photos...",
  "Calibrating to your budget...",
];

const AI_LOADING_STAGES = [
  "Searching routes with AI...",
  "Checking stays & budgets...",
  "Curating itineraries...",
];

interface DraggableTopCardProps {
  hasDetailsBeside: boolean;
  card: ItineraryCard;
  custom?: "left" | "right" | null;
  prefersReducedMotion: boolean;
  onSwipeRight: (card: ItineraryCard) => void;
  onSwipeLeft: (card: ItineraryCard) => void;
  onOpenDetails: (card: ItineraryCard) => void;
  onAsk: (card: ItineraryCard) => void;
  onPrepareExit: (dir: "left" | "right") => void;
}

const cardVariants = {
  enter: (prefersReducedMotion: boolean) =>
    prefersReducedMotion
      ? { opacity: 0 }
      : { scale: 0.97, y: 10, opacity: 0 },
  center: {
    scale: 1,
    y: 0,
    opacity: 1,
    transition: { duration: 0.26, ease: [0.32, 0.72, 0, 1] as const },
  },
  exit: (payload: {
    dir: "left" | "right" | null;
    prefersReducedMotion: boolean;
  }) =>
    payload.prefersReducedMotion
      ? { opacity: 0, transition: { duration: 0.12 } }
      : {
          x: payload.dir === "right" ? 420 : payload.dir === "left" ? -420 : 0,
          rotate: payload.dir === "right" ? 14 : payload.dir === "left" ? -14 : 0,
          opacity: 0,
          transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] as const },
        },
};

function DraggableTopCard({
  hasDetailsBeside,
  card,
  custom,
  prefersReducedMotion,
  onSwipeRight,
  onSwipeLeft,
  onOpenDetails,
  onAsk,
  onPrepareExit,
}: DraggableTopCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(
    x,
    [-220, 0, 220],
    prefersReducedMotion ? [0, 0, 0] : [-9, 0, 9]
  );
  const saveOpacity = useTransform(x, [24, 110], [0, 1]);
  const passOpacity = useTransform(x, [-110, -24], [1, 0]);
  const isDraggingRef = useRef(false);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const swipedRight = info.offset.x > 105 || info.velocity.x > 480;
    const swipedLeft = info.offset.x < -105 || info.velocity.x < -480;

    if (swipedRight) {
      onPrepareExit("right");
      onSwipeRight(card);
    } else if (swipedLeft) {
      onPrepareExit("left");
      onSwipeLeft(card);
    }

    setTimeout(() => {
      isDraggingRef.current = false;
    }, 60);
  };

  return (
    <motion.div
      key={card.id}
      style={{ x, rotate, touchAction: "pan-y" }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragStart={() => {
        isDraggingRef.current = true;
      }}
      onDragEnd={handleDragEnd}
      custom={{ dir: custom ?? null, prefersReducedMotion }}
      variants={cardVariants}
      initial={
        prefersReducedMotion ? { opacity: 0 } : { scale: 0.97, y: 10, opacity: 0 }
      }
      animate="center"
      exit="exit"
      className="relative z-10 w-full cursor-grab active:cursor-grabbing"
    >
      {/* Drag Stamp: SAVE */}
      <motion.div
        style={{ opacity: saveOpacity }}
        className="pointer-events-none absolute top-5 left-5 z-20"
        aria-hidden="true"
      >
        <div
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 shadow-md"
          style={{
            background: "var(--bg-cell)",
            border: "2px solid var(--green-text)",
            color: "var(--green-text)",
          }}
        >
          <Heart className="h-4.5 w-4.5 fill-current" strokeWidth={2.2} />
          <span className="t-headline font-bold tracking-wide">SAVE</span>
        </div>
      </motion.div>

      {/* Drag Stamp: PASS */}
      <motion.div
        style={{ opacity: passOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-20"
        aria-hidden="true"
      >
        <div
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 shadow-md"
          style={{
            background: "var(--bg-cell)",
            border: "2px solid var(--red-text)",
            color: "var(--red-text)",
          }}
        >
          <X className="h-4.5 w-4.5" strokeWidth={2.5} />
          <span className="t-headline font-bold tracking-wide">PASS</span>
        </div>
      </motion.div>

      <ItineraryCardView
        card={card}
        layout={hasDetailsBeside ? "beside" : "stack"}
        showTapHint={!hasDetailsBeside}
        onOpenDetails={() => {
          if (!isDraggingRef.current) {
            onOpenDetails(card);
          }
        }}
        onAsk={
          hasDetailsBeside
            ? undefined
            : () => {
                if (!isDraggingRef.current) onAsk(card);
              }
        }
      />
    </motion.div>
  );
}

export function SwipeDeck({
  hasDetailsBeside = false,
  deck,
  isLoadingInitial,
  isPrefetching,
  loadingStage,
  error,
  diagnostics,
  hasAiKey,
  lastPassPrompt,
  isInteractive,
  onSwipeRight,
  onSwipeLeft,
  onSelectDislikeReason,
  onDismissPassPrompt,
  onOpenDetails,
  onAsk,
  onRetry,
  onClearError,
  onOpenBriefEditor,
  onOpenKeys,
  onEnableOfflineDemo,
}: SwipeDeckProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [exitDirection, setExitDirection] = useState<"left" | "right" | null>(
    null
  );

  const topCard = deck[0] ?? null;
  const nextCard = deck[1] ?? null;

  // Keyboard shortcuts on Discover tab when no modal/input is focused
  useEffect(() => {
    if (!isInteractive || !topCard) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setExitDirection("left");
        onSwipeLeft(topCard);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setExitDirection("right");
        onSwipeRight(topCard);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onOpenDetails(topCard);
      } else if (e.key === "Enter" && tag !== "BUTTON" && tag !== "A") {
        e.preventDefault();
        onOpenDetails(topCard);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isInteractive, topCard, onSwipeLeft, onSwipeRight, onOpenDetails]);

  const handleActionPass = () => {
    if (!topCard) return;
    setExitDirection("left");
    onSwipeLeft(topCard);
  };

  const handleActionSave = () => {
    if (!topCard) return;
    setExitDirection("right");
    onSwipeRight(topCard);
  };

  // Loading Skeleton Screen
  if (isLoadingInitial && deck.length === 0) {
    const stages = LIVE_LOADING_STAGES.includes(loadingStage)
      ? LIVE_LOADING_STAGES
      : AI_LOADING_STAGES;
    const activeStageIndex = Math.max(0, stages.indexOf(loadingStage));

    return (
      <section
        aria-busy="true"
        aria-label="Loading curated trips"
        className="mx-auto max-w-[540px]"
      >
        <div className="apple-card overflow-hidden">
          <div
            className="aspect-[16/10] w-full animate-pulse relative flex flex-col justify-end p-5"
            style={{ background: "var(--fill-2)" }}
          >
            <div className="space-y-2">
              <div
                className="h-7 w-44 rounded-lg"
                style={{ background: "var(--fill)" }}
              />
              <div
                className="h-4 w-64 rounded-lg"
                style={{ background: "var(--fill)" }}
              />
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div
              className="rounded-[16px] p-4 space-y-3"
              style={{ background: "var(--bg-grouped)" }}
            >
              <div className="flex items-center gap-2.5">
                <Sparkles
                  className="h-4.5 w-4.5 animate-pulse"
                  style={{ color: "var(--accent-text)" }}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="t-headline">{loadingStage}</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {stages.map((stage, idx) => {
                  const done = idx <= activeStageIndex;
                  return (
                    <div key={stage} className="space-y-1.5">
                      <div
                        className="h-1.5 w-full rounded-full transition-colors"
                        style={{
                          background: done ? "var(--accent-fill)" : "var(--fill)",
                        }}
                      />
                      <span
                        className={`t-caption-2 block truncate ${
                          done ? "font-semibold" : "t-secondary"
                        }`}
                      >
                        {stage.replace("...", "")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <div
                className="h-8 w-24 rounded-[10px] animate-pulse"
                style={{ background: "var(--fill-2)" }}
              />
              <div
                className="h-8 w-24 rounded-[10px] animate-pulse"
                style={{ background: "var(--fill-2)" }}
              />
              <div
                className="h-8 w-28 rounded-[10px] animate-pulse"
                style={{ background: "var(--fill-2)" }}
              />
            </div>

            <div
              className="h-14 w-full rounded-[14px] animate-pulse"
              style={{ background: "var(--fill-2)" }}
            />
          </div>
        </div>
      </section>
    );
  }

  // Error State (when deck empty)
  if (error && !topCard) {
    return (
      <section className="mx-auto max-w-[540px]">
        <div className="apple-card p-6 text-center space-y-4">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: "var(--fill-2)", color: "var(--orange-text)" }}
          >
            <Compass className="h-7 w-7" strokeWidth={1.85} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="t-title-3">Could not load itineraries</h2>
            <p className="t-subhead t-secondary">{error}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <button
              type="button"
              onClick={() => {
                onClearError();
                onRetry();
              }}
              className="apple-btn apple-btn--prominent"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={onEnableOfflineDemo}
              className="apple-btn apple-btn--tinted"
            >
              <WifiOff className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Use Drift&apos;s own list</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Empty Deck State
  if (!topCard) {
    return (
      <section className="mx-auto max-w-[540px]">
        <div className="apple-card p-6 text-center space-y-4">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: "var(--fill-2)", color: "var(--accent-text)" }}
          >
            <Compass className="h-7 w-7" strokeWidth={1.85} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="t-title-3">You&apos;ve seen this batch</h2>
            <p className="t-subhead t-secondary">
              Pull fresh destinations tailored to your updated taste profile or
              widen your trip brief.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <button
              type="button"
              onClick={onRetry}
              className="apple-btn apple-btn--prominent"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>Discover More Trips</span>
            </button>
            <button
              type="button"
              onClick={onOpenBriefEditor}
              className="apple-btn apple-btn--tinted"
            >
              <SlidersHorizontal
                className="h-4 w-4"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Edit Trip Brief</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Discover trip itineraries"
      className="mx-auto max-w-[540px] space-y-4"
    >
      {/* Top inline error banner if deck still has cards */}
      {error && (
        <div
          role="alert"
          className="apple-card px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="t-footnote" style={{ color: "var(--orange-text)" }}>
            {error}
          </span>
          <button
            type="button"
            onClick={() => {
              onClearError();
              onRetry();
            }}
            className="min-h-[44px] min-w-[44px] px-3 t-footnote font-semibold shrink-0 cursor-pointer"
            style={{ color: "var(--accent-text)" }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Card Stack */}
      <div className="relative">
        {nextCard && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-0 origin-top opacity-85"
            style={{
              transform: "scale(0.96) translateY(12px)",
            }}
          >
            <ItineraryCardView
              card={nextCard}
              layout={hasDetailsBeside ? "beside" : "stack"}
              onOpenDetails={() => {}}
              showTapHint={false}
            />
          </div>
        )}

        <AnimatePresence
          mode="popLayout"
          custom={{ dir: exitDirection, prefersReducedMotion }}
        >
          <DraggableTopCard
            key={topCard.id}
            hasDetailsBeside={hasDetailsBeside}
            card={topCard}
            custom={exitDirection}
            prefersReducedMotion={prefersReducedMotion}
            onSwipeRight={onSwipeRight}
            onSwipeLeft={onSwipeLeft}
            onOpenDetails={onOpenDetails}
            onAsk={onAsk}
            onPrepareExit={setExitDirection}
          />
        </AnimatePresence>
      </div>

      {/* Tactile Liquid Glass Action Dock (Floating Control Layer) */}
      <div
        className="flex items-center justify-center gap-5 pt-2"
        role="group"
        aria-label="Itinerary swipe actions"
      >
        <button
          type="button"
          onClick={handleActionPass}
          aria-label={`Pass on ${topCard.destinationCity}`}
          className="glass flex h-[56px] w-[56px] items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
          style={{ color: "var(--red-text)" }}
        >
          <X className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onOpenDetails(topCard)}
          aria-label={`View full details for ${topCard.destinationCity}`}
          className="glass flex h-[48px] w-[48px] items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
          style={{ color: "var(--accent-text)" }}
        >
          <Eye className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleActionSave}
          aria-label={`Save ${topCard.destinationCity}`}
          className="glass flex h-[56px] w-[56px] items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
          style={{ color: "var(--green-text)" }}
        >
          <Heart className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      {/* Desktop Keyboard Hints */}
      <div className="hidden min-[900px]:flex items-center justify-center gap-5 t-caption-1 t-secondary">
        <span>
          <kbd className="font-semibold" style={{ color: "var(--label)" }}>
            ←
          </kbd>{" "}
          Pass
        </span>
        <span>
          <kbd className="font-semibold" style={{ color: "var(--label)" }}>
            ↑
          </kbd>{" "}
          Details
        </span>
        <span>
          <kbd className="font-semibold" style={{ color: "var(--label)" }}>
            →
          </kbd>{" "}
          Save
        </span>
      </div>

      {/* Helpful Inline CTA if No Live Travel Keys are Configured Yet */}
      {onOpenKeys &&
        (!hasAiKey || Boolean(diagnostics?.warningDetail)) && (
          <div className="apple-card px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <KeyRound
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--accent-text)" }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="t-caption-1 t-secondary leading-snug">
                {diagnostics?.warningDetail
                  ? diagnostics.warningDetail
                  : "These trips come from Drift's own list. With your Gemini or DeepSeek key, Drift searches everywhere."}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenKeys}
              className="apple-btn apple-btn--tinted shrink-0"
              style={{ padding: "0 14px", fontSize: "0.875rem" }}
            >
              {hasAiKey ? "Keys" : "Add a key"}
            </button>
          </div>
        )}

      {/* Subtle Prefetch Indicator */}
      {isPrefetching && (
        <div className="flex justify-center">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 t-caption-1 t-secondary"
            style={{
              background: "var(--bg-cell)",
              border: "0.5px solid var(--separator)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Curating next matches...</span>
          </span>
        </div>
      )}

      {/* Floating Non-Blocking Quick-Reason Pill after Left Swipe */}
      <AnimatePresence>
        {lastPassPrompt && (
          <motion.div
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            className="glass fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] min-[900px]:bottom-6 min-[1080px]:left-auto min-[1080px]:right-6 min-[1080px]:translate-x-0 z-[25] w-[min(92vw,460px)] rounded-[22px] px-3.5 py-2.5 shadow-xl"
            role="region"
            aria-label={`Optional pass reason for ${lastPassPrompt.card.destinationCity}`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="t-caption-1 font-semibold">
                Why pass on {lastPassPrompt.card.destinationCity}?
              </span>
              <button
                type="button"
                onClick={onDismissPassPrompt}
                aria-label="Dismiss feedback prompt"
                className="flex h-[44px] w-[44px] -my-2 -mr-2 items-center justify-center rounded-full cursor-pointer"
                style={{ color: "var(--label-2)" }}
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DISLIKE_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => onSelectDislikeReason(reason)}
                  className="min-h-[44px] rounded-full px-3 py-1.5 t-caption-1 font-semibold transition-transform active:scale-95 cursor-pointer"
                  style={{
                    background: "var(--bg-cell)",
                    color: "var(--label)",
                    border: "0.5px solid var(--separator)",
                  }}
                >
                  {DISLIKE_REASON_LABELS[reason]}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

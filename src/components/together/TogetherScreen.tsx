"use client";

import Link from "next/link";
import React, { useEffect, useRef } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { X } from "lucide-react";
import { DriftLogo } from "@/components/DriftLogo";

/** The page around one step: the wordmark, one thing beside it, and the step. */
export function TogetherScreen({
  aside,
  room,
  onLogo,
  children,
}: {
  aside?: React.ReactNode;
  /** Colours of the place on screen and the next one. With them the step fills one screen. */
  room?: { place: string; next: string; drift: MotionValue<number> };
  /** Without it the wordmark leads to Drift. */
  onLogo?: () => void;
  children: React.ReactNode;
}) {
  return room ? (
    <Room room={room} aside={aside} onLogo={onLogo}>
      {children}
    </Room>
  ) : (
    <div className="flex min-h-full w-full flex-col" style={{ background: "var(--bg-grouped)" }}>
      <Header aside={aside} onLogo={onLogo} />
      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 pt-3 pb-8 min-[900px]:px-6 min-[900px]:pt-6">
        {children}
      </main>
    </div>
  );
}

function Room({
  room,
  aside,
  onLogo,
  children,
}: {
  room: { place: string; next: string; drift: MotionValue<number> };
  aside?: React.ReactNode;
  onLogo?: () => void;
  children: React.ReactNode;
}) {
  const driftPercent = useTransform(room.drift, (value) => `${Math.round(value * 100)}%`);
  return (
    <motion.div
      className="place place-room flex h-dvh w-full flex-col overflow-hidden"
      style={
        {
          "--place": room.place,
          "--place-next": room.next,
          "--drift": driftPercent,
        } as React.ComponentProps<typeof motion.div>["style"]
      }
    >
      <Header aside={aside} onLogo={onLogo} />
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto">{children}</main>
    </motion.div>
  );
}

function Header({ aside, onLogo }: { aside?: React.ReactNode; onLogo?: () => void }) {
  const logo = "flex min-h-[48px] min-w-[44px] shrink-0 items-center cursor-pointer";
  return (
    <header
      className="mx-auto flex w-full max-w-[1080px] shrink-0 items-center justify-between gap-3 px-4 min-[900px]:min-h-[64px] min-[900px]:px-6"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      {onLogo ? (
        <button type="button" onClick={onLogo} aria-label="Drift, back" className={logo}>
          <DriftLogo size="sm" />
        </button>
      ) : (
        <Link href="/" aria-label="Drift, to the start" className={logo}>
          <DriftLogo size="sm" />
        </Link>
      )}
      {aside}
    </header>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close Swipe together"
      className="-mr-2 flex h-[48px] w-[48px] shrink-0 items-center justify-center cursor-pointer"
    >
      <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}

/** The heading of a step. It takes the focus, so that a screen reader starts here. */
export function StepHeading({
  children,
  className = "t-poster",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={`outline-none ${className}`}>
      {children}
    </h1>
  );
}

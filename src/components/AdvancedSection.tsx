"use client";

import React, { useId } from "react";
import {
  GoogleSignIn,
  type GoogleSignInProps,
} from "@/components/GoogleSignIn";
import { KeyVaultView, type KeyVaultViewProps } from "@/components/KeyVaultView";
import { VisitorDataOffer } from "@/components/VisitorDataOffer";
import type { GoogleUserSession } from "@/types/travel";

export interface AdvancedSectionProps {
  user: GoogleUserSession | null;
  /** False for a visitor, and after a session ran out. */
  hasSession: boolean;
  signIn: GoogleSignInProps;
  /** Trips of an account are in this browser, but nobody is signed in. */
  hasHiddenAccountTrips: boolean;
  visitorData: { tripCount: number; hasCountries?: boolean } | null;
  onAddVisitorData: () => boolean;
  keyVault: KeyVaultViewProps;
  isOfflineDemo: boolean;
  onToggleOfflineDemo: (enabled: boolean) => void;
}

export function AdvancedSection({
  user,
  hasSession,
  signIn,
  hasHiddenAccountTrips,
  visitorData,
  onAddVisitorData,
  keyVault,
  isOfflineDemo,
  onToggleOfflineDemo,
}: AdvancedSectionProps) {
  const sectionId = useId();

  return (
    <div className="space-y-5">
      <p className="px-1 t-subhead t-secondary">
        You don&apos;t need anything on this page to use Drift. Sign in and add
        your own keys to switch on live prices, AI trip ideas and live stopover
        search.
      </p>

      {hasHiddenAccountTrips && (
        <p className="px-1 t-subhead">
          Trips saved with an account are in this browser. Sign in to see them.
        </p>
      )}

      {!hasSession && (
        <>
          {user && (
            <p role="status" className="px-1 t-subhead">
              Your sign-in has ended. Sign in again to use your keys.
            </p>
          )}
          <GoogleSignIn {...signIn} />
        </>
      )}

      {visitorData && (
        <VisitorDataOffer
          tripCount={visitorData.tripCount}
          hasCountries={visitorData.hasCountries}
          onAdd={onAddVisitorData}
        />
      )}

      {hasSession ? (
        <>
          <KeyVaultView {...keyVault} />
          <div className="apple-card p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div
                id={`${sectionId}-built-in`}
                className="t-subhead font-semibold"
              >
                Built-in trips only
              </div>
              <p className="t-caption-1 t-secondary">
                Search without using your keys. Prices are then estimates.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isOfflineDemo}
              aria-labelledby={`${sectionId}-built-in`}
              onClick={() => onToggleOfflineDemo(!isOfflineDemo)}
              className="apple-switch"
            />
          </div>
        </>
      ) : (
        <section
          aria-labelledby={`${sectionId}-keys`}
          className="apple-card p-4 sm:p-5 space-y-3"
        >
          <div>
            <h2 id={`${sectionId}-keys`} className="t-headline">
              Your own keys
            </h2>
            <p className="t-footnote t-secondary mt-0.5">
              Once you are signed in, you can add keys here. They are saved only
              in this browser.
            </p>
          </div>
          <ul className="space-y-1.5 t-subhead">
            <li>
              <strong>Live flight and stay prices:</strong> SerpApi or SearchApi
            </li>
            <li>
              <strong>AI trip ideas:</strong> Gemini or DeepSeek
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}

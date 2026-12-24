import Link from "next/link";
import type { ReactNode } from "react";
import { DriftLogo } from "@/components/DriftLogo";

/** A plain page to read, with the way back to Drift. */
export function TextPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col" style={{ background: "var(--bg-grouped)" }}>
      <header
        className="mx-auto flex w-full max-w-[1080px] items-center px-4 min-[900px]:min-h-[64px] min-[900px]:px-6"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <Link
          href="/"
          aria-label="Drift, to the trips"
          className="flex min-h-[48px] min-w-[44px] items-center"
        >
          <DriftLogo size="sm" />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 pb-10 pt-3 min-[900px]:px-6">
        <h1 className="t-poster">{title}</h1>
        {children}
        <p className="mt-8">
          <Link href="/" className="apple-btn apple-btn--prominent">
            Back to Drift
          </Link>
        </p>
      </main>
    </div>
  );
}

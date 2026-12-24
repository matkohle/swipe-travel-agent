"use client";

import { TextPage } from "@/components/TextPage";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <TextPage title="That went wrong.">
      <div className="mt-3 max-w-[46ch] space-y-4">
        <p className="t-body">
          Drift ran into a problem. Your saved trips are still in this browser.
        </p>
        <button type="button" onClick={() => retry()} className="apple-btn apple-btn--outline">
          Try again
        </button>
      </div>
    </TextPage>
  );
}

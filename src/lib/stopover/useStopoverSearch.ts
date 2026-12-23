"use client";

import { useCallback, useRef, useState } from "react";
import { buildByokHeaders } from "@/lib/api/byokHeaders";
import { generateDemoStopovers } from "@/lib/stopover/demoPrices";
import {
  StopoverResponseSchema,
  type StopoverRequest,
  type StopoverResponse,
  type UserApiKeys,
} from "@/types/travel";

type StopoverSearchState =
  | { status: "idle" | "loading" }
  | { status: "ready"; result: StopoverResponse }
  | { status: "failed"; message: string; request: StopoverRequest };

export function useStopoverSearch(apiKeys: UserApiKeys) {
  const [state, setState] = useState<StopoverSearchState>({ status: "idle" });
  const latestSearch = useRef(0);

  const search = useCallback(
    async (request: StopoverRequest, useDemoPrices: boolean) => {
      const id = ++latestSearch.current;
      const finish = (next: StopoverSearchState) => {
        // A newer search, or going back to the form, makes this answer obsolete.
        if (id === latestSearch.current) setState(next);
      };
      setState({ status: "loading" });

      if (useDemoPrices) {
        finish({ status: "ready", result: await generateDemoStopovers(request) });
        return;
      }

      try {
        const response = await fetch("/api/stopovers", {
          method: "POST",
          headers: buildByokHeaders(apiKeys),
          body: JSON.stringify(request),
        });
        const body: unknown = await response.json().catch(() => null);
        const parsed = StopoverResponseSchema.safeParse(body);
        if (response.ok && parsed.success) {
          finish({ status: "ready", result: parsed.data });
          return;
        }
        const message = (body as { error?: unknown } | null)?.error;
        finish({
          status: "failed",
          request,
          message:
            typeof message === "string"
              ? message
              : "Could not compare stopovers. Please try again.",
        });
      } catch {
        finish({
          status: "failed",
          request,
          message: "Could not reach Drift. Check your connection.",
        });
      }
    },
    [apiKeys]
  );

  const reset = useCallback(() => {
    latestSearch.current += 1;
    setState({ status: "idle" });
  }, []);

  return { state, search, reset };
}

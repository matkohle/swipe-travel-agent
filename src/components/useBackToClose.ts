import { useEffect, useRef } from "react";

const depthOf = (state: unknown): number => {
  const depth = (state as { driftDepth?: unknown } | null)?.driftDepth;
  return typeof depth === "number" ? depth : 0;
};

/**
 * Lets the browser's Back close what lies over the page, as people expect on a
 * phone. Opening adds a history entry. Closing in any other way takes it out again.
 */
export function useBackToClose(isOpen: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const depth = depthOf(window.history.state) + 1;
    // Next.js keeps its own state in the entry and needs it to stay there.
    window.history.pushState({ ...window.history.state, driftDepth: depth }, "");
    const handlePop = () => {
      // With one sheet over another, Back only closes the upper one.
      if (depthOf(window.history.state) < depth) closeRef.current();
    };
    window.addEventListener("popstate", handlePop);
    return () => {
      window.removeEventListener("popstate", handlePop);
      if (depthOf(window.history.state) === depth) window.history.back();
    };
  }, [isOpen]);
}

import { useLayoutEffect, useRef } from "react";

/**
 * Moves the focus into something that lies over the page, and back to what opened
 * it afterwards. Returns the ref for the element that gets the focus first.
 */
export function useSheetFocus<T extends HTMLElement>(isOpen = true) {
  const firstRef = useRef<T>(null);
  useLayoutEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    firstRef.current?.focus();
    return () => {
      // The page below is out of reach until the sheet has gone.
      window.setTimeout(() => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      });
    };
  }, [isOpen]);
  return firstRef;
}

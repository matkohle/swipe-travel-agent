"use client";

import React, { useLayoutEffect, useRef } from "react";

/** The range of Archivo's width axis, in percent. */
const NARROWEST = 62;
const WIDEST = 125;

/**
 * Sets a place name like a poster: always as tall as `maxSize`, with the letters
 * stretched or squeezed until the line fills its box. Only a name that is too long
 * for the narrowest letters gets smaller.
 */
export function PlaceName({
  name,
  maxSize,
  as: Tag = "h2",
  id,
}: {
  name: string;
  /** Letter height in px for a box of this width. */
  maxSize: (width: number) => number;
  /** A heading, or a span inside a button. */
  as?: "h2" | "span";
  id?: string;
}) {
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const text = textRef.current;
    const box = text?.parentElement;
    if (!text || !box) return;

    const fit = () => {
      const available = box.clientWidth;
      if (available === 0) return;
      const size = maxSize(available);
      const measure = (width: number) => {
        text.style.fontStretch = `${width}%`;
        return text.offsetWidth;
      };
      text.style.fontSize = `${size}px`;
      const narrow = measure(NARROWEST);
      const wide = measure(WIDEST);
      const share = (available - narrow) / Math.max(1, wide - narrow);
      const stretch =
        NARROWEST + (WIDEST - NARROWEST) * Math.min(1, Math.max(0, share));
      // Widths between the two ends are not exactly linear, so check the result.
      const actual = measure(stretch);
      if (actual > available) {
        text.style.fontSize = `${Math.floor((size * available * 10) / actual) / 10}px`;
      }
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    let isMounted = true;
    void document.fonts.ready.then(() => isMounted && fit());
    return () => {
      isMounted = false;
      observer.disconnect();
    };
  }, [name, maxSize]);

  return (
    <Tag id={id} className="block w-full">
      <span
        ref={textRef}
        className="inline-block whitespace-nowrap font-extrabold"
        style={{ marginLeft: "-0.04em", lineHeight: 1.08, letterSpacing: "-0.02em" }}
      >
        {name}
      </span>
    </Tag>
  );
}

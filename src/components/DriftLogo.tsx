import React from "react";

/** Each letter a little wider than the last: the name drifts. */
const LETTERS = [
  ["D", 62],
  ["r", 76],
  ["i", 92],
  ["f", 108],
  ["t", 125],
] as const;

export function DriftLogo({ size = 26 }: { size?: number }) {
  return (
    <span
      role="img"
      aria-label="Drift"
      className="inline-block font-extrabold leading-none"
      style={{ fontSize: size, letterSpacing: "-0.01em" }}
    >
      {LETTERS.map(([letter, width]) => (
        <span key={letter} aria-hidden="true" style={{ fontStretch: `${width}%` }}>
          {letter}
        </span>
      ))}
    </span>
  );
}

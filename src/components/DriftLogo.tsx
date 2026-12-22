"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

export type DriftLogoSize = "sm" | "md" | "lg";

interface DriftLogoProps {
  size?: DriftLogoSize;
  animated?: boolean;
  showWordmark?: boolean;
  subtitle?: string;
  pulse?: boolean;
  className?: string;
}

const SIZE_MAP: Record<
  DriftLogoSize,
  {
    boxClass: string;
    radiusClass: string;
    svgClass: string;
    wordmarkClass: string;
    gapClass: string;
  }
> = {
  sm: {
    boxClass: "h-9 w-9",
    radiusClass: "rounded-[10px]",
    svgClass: "h-6 w-6",
    wordmarkClass: "t-headline font-bold tracking-tight",
    gapClass: "gap-2.5",
  },
  md: {
    boxClass: "h-11 w-11",
    radiusClass: "rounded-[12px]",
    svgClass: "h-7 w-7",
    wordmarkClass: "t-title-2 font-bold tracking-tight",
    gapClass: "gap-3",
  },
  lg: {
    boxClass: "h-[72px] w-[72px]",
    radiusClass: "rounded-[19px]",
    svgClass: "h-12 w-12",
    wordmarkClass: "t-large-title font-bold tracking-tight",
    gapClass: "gap-3.5",
  },
};

export function DriftLogo({
  size = "md",
  animated = false,
  showWordmark = true,
  subtitle,
  pulse = false,
  className = "",
}: DriftLogoProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const spec = SIZE_MAP[size];
  const shouldAnimate = animated && !prefersReducedMotion;
  const shouldPulse = pulse && !prefersReducedMotion;

  return (
    <div className={`inline-flex items-center ${spec.gapClass} ${className}`}>
      <motion.div
        initial={shouldAnimate ? { scale: 0.86, opacity: 0 } : false}
        animate={
          shouldPulse
            ? { scale: [1, 1.045, 1], opacity: 1 }
            : { scale: 1, opacity: 1 }
        }
        transition={
          shouldPulse
            ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
            : { type: "spring", stiffness: 260, damping: 22, mass: 0.8 }
        }
        className={`relative flex shrink-0 items-center justify-center overflow-hidden ${spec.boxClass} ${spec.radiusClass}`}
        style={{
          background:
            "linear-gradient(155deg, #2196FF 0%, #0071EC 52%, #004EB8 100%)",
          boxShadow:
            "inset 0 1px 0 rgba(255, 255, 255, 0.44), inset 0 0 0 0.75px rgba(255, 255, 255, 0.24), 0 6px 18px rgba(0, 113, 236, 0.22)",
        }}
        aria-hidden="true"
      >
        {/* Top-left ambient specular highlight */}
        <span
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 28% 20%, rgba(255, 255, 255, 0.28) 0%, transparent 66%)",
          }}
        />

        <svg viewBox="0 0 64 64" className={`relative ${spec.svgClass}`}>
          {/* Precision outer compass ring */}
          <circle
            cx="32"
            cy="32"
            r="19.5"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.3"
            strokeWidth="1.9"
          />

          {/* Four cardinal ticks */}
          <line
            x1="32"
            y1="10.25"
            x2="32"
            y2="13.5"
            stroke="#FFFFFF"
            strokeOpacity="0.88"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line
            x1="53.75"
            y1="32"
            x2="50.5"
            y2="32"
            stroke="#FFFFFF"
            strokeOpacity="0.54"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <line
            x1="32"
            y1="53.75"
            x2="32"
            y2="50.5"
            stroke="#FFFFFF"
            strokeOpacity="0.54"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <line
            x1="10.25"
            y1="32"
            x2="13.5"
            y2="32"
            stroke="#FFFFFF"
            strokeOpacity="0.54"
            strokeWidth="1.35"
            strokeLinecap="round"
          />

          {/* Magnetic compass rose needle with spring settle */}
          <motion.g
            initial={shouldAnimate ? { rotate: -18 } : { rotate: 38 }}
            animate={{ rotate: 38 }}
            transition={
              shouldAnimate
                ? {
                    type: "spring",
                    stiffness: 150,
                    damping: 14,
                    mass: 0.9,
                    delay: 0.08,
                  }
                : { duration: 0 }
            }
            style={{ originX: "32px", originY: "32px" }}
          >
            <g transform="translate(32 32)">
              <polygon points="0,-16 -5,0 0,0" fill="#FFFFFF" />
              <polygon points="0,-16 5,0 0,0" fill="#DCEBFF" />
              <polygon
                points="0,16 5,0 -5,0"
                fill="#FFFFFF"
                fillOpacity="0.44"
              />
              <circle cx="0" cy="0" r="2.3" fill="#0071EC" />
              <circle cx="0" cy="0" r="1.05" fill="#FFFFFF" />
            </g>
          </motion.g>
        </svg>
      </motion.div>

      {showWordmark && (
        <div className="min-w-0">
          <span
            className={`${spec.wordmarkClass} block leading-none`}
            style={{ color: "var(--label)" }}
          >
            Drift
          </span>
          {subtitle && (
            <span className="t-caption-1 t-secondary block mt-0.5 truncate">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

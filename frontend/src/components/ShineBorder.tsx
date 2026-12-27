"use client";

import type { CSSProperties } from "react";

interface ShineBorderProps {
  borderWidth?: number;
  duration?: number;
  shineColor?: string | string[];
  className?: string;
  style?: CSSProperties;
}

/**
 * Animated perimeter-only border shine using CSS mask-composite.
 * Renders strictly along the card border without affecting interior content.
 */
export function ShineBorder({
  borderWidth = 1.5,
  duration = 7,
  shineColor = ["#4FD1C5", "#38BDF8", "#34D399", "#FACC15", "#FB7185", "#4FD1C5"],
  className = "",
  style,
}: ShineBorderProps) {
  const colorList = Array.isArray(shineColor) ? shineColor.join(",") : shineColor;

  return (
    <div
      aria-hidden="true"
      style={
        {
          "--border-width": `${borderWidth}px`,
          "--duration": `${duration}s`,
          padding: `${borderWidth}px`,
          backgroundImage: `linear-gradient(125deg, ${colorList})`,
          backgroundSize: "300% 300%",
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          maskComposite: "exclude",
          ...style,
        } as CSSProperties
      }
      className={`pointer-events-none absolute inset-0 rounded-[inherit] will-change-[background-position] animate-shine ${className}`}
    />
  );
}

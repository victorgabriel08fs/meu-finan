"use client";

import { m, useReducedMotion } from "motion/react";
import {
  BAR_GROW_MS,
  BAR_STAGGER_MS,
  EASE_ENTER,
  staggerDelay,
} from "./motion";

/**
 * Average of one mood against the highest one, as a bar that grows from 0 on
 * first view (staggered by row). One colour for every mood: no colour judges
 * a mood. Reduced motion: already full width, no growth.
 */
export function MoodBar({ share, index }: { share: number; index: number }) {
  const reduce = useReducedMotion();
  const width = share > 0 ? Math.max(3, Math.min(100, share * 100)) : 0;
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 w-full overflow-hidden rounded-chip bg-surface-3"
    >
      <m.span
        className="block h-full origin-left rounded-chip bg-primary"
        style={{ width: `${width}%` }}
        // The same first frame on the server and the client; with reduced
        // motion the bar is full at once.
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={
          reduce
            ? { duration: 0 }
            : {
                duration: BAR_GROW_MS / 1000,
                ease: EASE_ENTER,
                delay: staggerDelay(index, BAR_STAGGER_MS, 5),
              }
        }
      />
    </span>
  );
}

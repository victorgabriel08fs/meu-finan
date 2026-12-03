"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useState } from "react";
import { stepsLabel } from "@/lib/personal-goals/labels";
import { cn } from "@/lib/utils";
import {
  COUNTER_RISE_PX,
  COUNTER_TICK_MS,
  EASE_ENTER,
  EASE_STANDARD,
  PROGRESS_CHANGE_MS,
  PROGRESS_GROW_MS,
  REDUCED_FADE_MS,
} from "./motion";

/**
 * A goal's steps as a 6px bar: it grows from 0 on first view (scaleX from
 * the left edge, never width) and follows each change. Same first frame on
 * server and client; reduced motion only drops the duration.
 */
export function GoalProgressBar({
  done,
  total,
  label,
  className,
}: {
  done: number;
  total: number;
  /** Accessible name: the goal's name. */
  label: string;
  className?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [grown, setGrown] = useState(false);
  const ratio = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <div
      role="progressbar"
      aria-label={`Etapas de “${label}”`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={total > 0 ? done : undefined}
      aria-valuetext={stepsLabel(done, total)}
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-surface-2",
        className,
      )}
    >
      <m.div
        className="h-full origin-left rounded-full bg-primary"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={
          reduce
            ? { duration: 0 }
            : grown
              ? { duration: PROGRESS_CHANGE_MS / 1000, ease: EASE_STANDARD }
              : { duration: PROGRESS_GROW_MS / 1000, ease: EASE_ENTER }
        }
        onAnimationComplete={() => setGrown(true)}
      />
    </div>
  );
}

/**
 * "3 de 5 etapas": when a step is done the number rolls (the old one leaves
 * upwards inside a box of fixed height); otherwise, and with reduced motion,
 * a crossfade. Decorative next to the bar, which says the same.
 */
export function StepsCount({
  done,
  total,
  className,
}: {
  done: number;
  total: number;
  className?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [shown, setShown] = useState({ done, rise: false });
  if (shown.done !== done) setShown({ done, rise: done > shown.done });
  const rise = shown.rise && !reduce;
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const tick = { duration: COUNTER_TICK_MS / 1000, ease: EASE_STANDARD };
  if (total === 0) {
    return <span className={className}>{stepsLabel(0, 0)}</span>;
  }
  return (
    <span className={className}>
      <span className="relative inline-grid h-[1lh] min-w-[1ch] overflow-hidden align-bottom tabular-nums">
        <AnimatePresence initial={false}>
          <m.span
            key={done}
            className="[grid-area:1/1] text-left"
            initial={rise ? { y: COUNTER_RISE_PX, opacity: 0 } : { opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={rise ? { y: -COUNTER_RISE_PX, opacity: 0 } : { opacity: 0 }}
            transition={reduce ? fade : rise ? tick : { duration: 0.16 }}
          >
            {done}
          </m.span>
        </AnimatePresence>
      </span>
      {` de ${total} ${total === 1 ? "etapa" : "etapas"}`}
    </span>
  );
}

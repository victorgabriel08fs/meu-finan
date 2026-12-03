"use client";

import { Flame } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Streak } from "@/lib/habits/stats";
import { cn } from "@/lib/utils";
import { habitTextClass } from "./habit-colors";
import {
  COUNTER_RISE_PX,
  COUNTER_TICK_MS,
  EASE_STANDARD,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

function unitText({ count, unit }: Streak): string {
  if (unit === "week") return count === 1 ? "semana" : "semanas seguidas";
  return count === 1 ? "dia" : "dias seguidos";
}

/**
 * The streak: a flame and the count. When it goes up the old number leaves
 * upwards and the new one comes from below inside a box of fixed size, and
 * the flame pops; going down or to zero is a plain crossfade. Reduced motion:
 * crossfade only. The flame takes the habit's colour from 1 on.
 */
export function HabitStreak({
  streak,
  color,
  id,
  className,
}: {
  streak: Streak;
  color: string;
  /** For aria-describedby on the check button. */
  id?: string;
  className?: string;
}) {
  const reduce = useReducedMotion() === true;
  const [shown, setShown] = useState({ count: streak.count, rise: false });
  if (shown.count !== streak.count) {
    setShown({ count: streak.count, rise: streak.count > shown.count });
  }
  const rise = shown.rise && !reduce;
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const tick = { duration: COUNTER_TICK_MS / 1000, ease: EASE_STANDARD };
  return (
    <span
      id={id}
      className={cn(
        "inline-flex flex-wrap items-center gap-x-1 text-callout",
        className,
      )}
    >
      <m.span
        key={rise ? `pop-${streak.count}` : "flame"}
        aria-hidden="true"
        className={cn(
          "flex transition-colors duration-160",
          streak.count > 0 ? habitTextClass(color) : "text-fg-3",
        )}
        initial={rise ? { scale: 0.6 } : false}
        animate={{ scale: 1 }}
        transition={POP_SPRING}
      >
        <Flame className="size-4" strokeWidth={2} />
      </m.span>
      <span className="relative inline-grid h-[1lh] min-w-[1ch] overflow-hidden font-semibold text-fg tabular-nums">
        <AnimatePresence initial={false}>
          <m.span
            key={streak.count}
            className="[grid-area:1/1] text-left"
            initial={rise ? { y: COUNTER_RISE_PX, opacity: 0 } : { opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={rise ? { y: -COUNTER_RISE_PX, opacity: 0 } : { opacity: 0 }}
            transition={reduce ? fade : rise ? tick : { duration: 0.16 }}
          >
            {streak.count}
          </m.span>
        </AnimatePresence>
      </span>
      <span className="text-fg-2">{unitText(streak)}</span>
    </span>
  );
}

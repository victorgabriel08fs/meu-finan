"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { habitDiscClass } from "./habit-colors";
import {
  ALL_DONE_PULSE_MS,
  CHECK_DRAW_DELAY_MS,
  CHECK_DRAW_MS,
  CHECK_FILL_MS,
  CHECK_UNDO_MS,
  EASE_ENTER,
  EASE_EXIT,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

const MARK_SIZES = {
  sm: { box: "size-6", glyph: "size-3.5" },
  md: { box: "size-8", glyph: "size-4.5" },
  lg: { box: "size-11", glyph: "size-6" },
} as const;

export type CheckMarkSize = keyof typeof MARK_SIZES;

/**
 * The visual of a mark: an empty ring, or a disc in the habit's colour with a
 * check. Marking grows the disc (a little overshoot), draws the check and
 * sends one pulse; unmarking shrinks them. Reduced motion: opacity only, no
 * pulse. Its box never changes size, so nothing around it moves.
 */
export function CheckMark({
  checked,
  color,
  size = "md",
  pulse = 0,
}: {
  checked: boolean;
  color: string;
  size?: CheckMarkSize;
  /** Bumped on each mark made here: one pulse per bump. */
  pulse?: number;
}) {
  const reduce = useReducedMotion() === true;
  const metrics = MARK_SIZES[size];
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full border-2 border-border-strong",
        metrics.box,
      )}
    >
      {pulse > 0 && checked && !reduce ? (
        <m.span
          key={pulse}
          className="pointer-events-none absolute -inset-0.5 rounded-full bg-primary-soft"
          initial={{ scale: 1, opacity: 0.9 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: ALL_DONE_PULSE_MS / 1000, ease: EASE_ENTER }}
        />
      ) : null}
      <AnimatePresence initial={false}>
        {checked ? (
          <m.span
            key="disc"
            className={cn(
              "absolute -inset-0.5 flex items-center justify-center rounded-full",
              habitDiscClass(color),
            )}
            initial={reduce ? { opacity: 0 } : { scale: 0, opacity: 1 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={
              reduce
                ? { opacity: 0, transition: fade }
                : {
                    scale: 0,
                    opacity: 0,
                    transition: {
                      duration: CHECK_UNDO_MS / 1000,
                      ease: EASE_EXIT,
                    },
                  }
            }
            transition={
              reduce
                ? fade
                : { ...POP_SPRING, opacity: { duration: CHECK_FILL_MS / 1000 } }
            }
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={metrics.glyph}
            >
              <m.path
                d="M5 12.5l4.5 4.5L19 7.5"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: CHECK_DRAW_MS / 1000,
                  ease: EASE_ENTER,
                  delay: CHECK_DRAW_DELAY_MS / 1000,
                }}
              />
            </svg>
          </m.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}

/**
 * Marks a habit done on a day: a 44px (56px for `lg`) checkbox. Taps while
 * its change is on the way are ignored without looking disabled (aria-busy).
 * Pressing scales it down a little; with reduced motion the press is a
 * --surface-3 background instead.
 */
export function HabitCheckButton({
  checked,
  color,
  label,
  describedBy,
  busy = false,
  size = "md",
  onCheckedChange,
  className,
}: {
  checked: boolean;
  color: string;
  label: string;
  describedBy?: string;
  busy?: boolean;
  size?: "md" | "lg";
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}) {
  const [pulse, setPulse] = useState(0);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a styled checkbox that animates; Space and Enter work as on a button
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      aria-busy={busy || undefined}
      onClick={() => {
        if (busy) return;
        if (!checked) setPulse((n) => n + 1);
        onCheckedChange(!checked);
      }}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full transition-[scale,background-color] duration-100 ease-standard active:scale-92 motion-reduce:active:scale-100 motion-reduce:active:bg-surface-3",
        size === "lg" ? "size-14" : "size-11",
        className,
      )}
    >
      <CheckMark
        checked={checked}
        color={color}
        size={size === "lg" ? "lg" : "md"}
        pulse={pulse}
      />
    </button>
  );
}

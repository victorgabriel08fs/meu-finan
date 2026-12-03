"use client";

import { m, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { MOOD_LABELS, MOOD_LEVELS, type MoodLevel } from "@/lib/mood/levels";
import { cn } from "@/lib/utils";
import { MOOD_ICONS } from "./mood-levels-ui";
import {
  POP_SPRING,
  PRESS_SCALE,
  REDUCED_FADE_MS,
  SELECTION_SPRING,
} from "./motion";

type MoodPickerProps = {
  value: MoodLevel | null;
  onChange: (level: MoodLevel) => void;
  /** Id of the visible question that names the group. */
  labelledBy: string;
  /** Smaller icons (the Início's card). */
  compact?: boolean;
  disabled?: boolean;
  /**
   * False where picking saves at once (the Início's card): arrows only move
   * the focus, and Space or Enter picks.
   */
  arrowsSelect?: boolean;
};

/**
 * The five moods as a radio group (doc 02 §6.21, §11): arrows move and pick,
 * one tab stop (the picked level, or the first). The visible label names each
 * option: no aria-label or title, so the level never lands in a click
 * selector (Sentry breadcrumbs).
 *
 * Motion: the highlight slides to the picked mood on the selection spring and
 * its face bounces; a press sinks the option. With reduced motion the
 * highlight crossfades in place and the face only changes colour.
 */
export function MoodPicker({
  value,
  onChange,
  labelledBy,
  compact = false,
  disabled = false,
  arrowsSelect = true,
}: MoodPickerProps) {
  const reduce = useReducedMotion();
  const pillId = `mood-pill-${useId()}`;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focused, setFocused] = useState<MoodLevel | null>(null);
  // Bounce only for a pick made here, not for the value the screen opened with.
  const [picked, setPicked] = useState<MoodLevel | null>(null);
  const focusable = (arrowsSelect ? null : focused) ?? value ?? MOOD_LEVELS[0];

  function pick(level: MoodLevel) {
    setPicked(level);
    onChange(level);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = (index + 1) % MOOD_LEVELS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = (index - 1 + MOOD_LEVELS.length) % MOOD_LEVELS.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = MOOD_LEVELS.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    setFocused(MOOD_LEVELS[next]);
    if (arrowsSelect) pick(MOOD_LEVELS[next]);
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      // Columns of at least 3.25rem: five in a row at 360px, and with large
      // text the moods reflow into fewer columns instead of squeezing.
      className="grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-2"
    >
      {MOOD_LEVELS.map((level, index) => {
        const Icon = MOOD_ICONS[level];
        const checked = value === level;
        return (
          <m.button
            key={level}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={level === focusable ? 0 : -1}
            disabled={disabled}
            onClick={() => pick(level)}
            onKeyDown={(event) => onKeyDown(event, index)}
            whileTap={reduce || disabled ? undefined : { scale: PRESS_SCALE }}
            transition={SELECTION_SPRING}
            className={cn(
              "relative isolate flex min-h-11 min-w-0 flex-col items-center justify-start gap-1 rounded-control bg-surface-2 px-0.5 text-center transition-colors duration-160 active:bg-surface-3 disabled:opacity-40",
              compact ? "py-1.5" : "py-2.5",
              checked ? "text-on-primary-soft" : "text-fg-2 hover:text-fg",
            )}
          >
            {checked ? (
              <m.span
                aria-hidden="true"
                layoutId={reduce ? undefined : pillId}
                // Only a pick made here fades in: the server render never depends on
                // the reduced-motion preference (no hydration mismatch).
                initial={reduce && picked === level ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={
                  reduce
                    ? { duration: REDUCED_FADE_MS / 1000 }
                    : SELECTION_SPRING
                }
                className="absolute inset-0 -z-10 rounded-control border border-primary bg-primary-soft"
              />
            ) : null}
            <m.span
              aria-hidden="true"
              className="flex"
              // A new key replays the bounce on every pick of this face.
              key={checked && picked === level && !reduce ? "on" : "off"}
              initial={
                checked && picked === level && !reduce
                  ? { scale: 0.7, rotate: -12 }
                  : false
              }
              animate={{ scale: 1, rotate: 0 }}
              transition={POP_SPRING}
            >
              <Icon
                strokeWidth={1.75}
                className={compact ? "size-6" : "size-7"}
              />
            </m.span>
            {/* Same weight picked or not: a bolder label could wrap and
                move the row. */}
            <span className="w-full min-w-0 text-caption text-balance break-words hyphens-auto">
              {MOOD_LABELS[level]}
            </span>
          </m.button>
        );
      })}
    </div>
  );
}

"use client";

import { m, useReducedMotion } from "motion/react";
import {
  type ComponentType,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import {
  POP_SPRING,
  PRESS_SCALE,
  REDUCED_FADE_MS,
  SELECTION_SPRING,
} from "./motion";

/** An icon of a level: a Lucide icon or one drawn alike. */
export type LevelIcon = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

export type LevelPickerProps<L extends number> = {
  levels: readonly L[];
  labels: Record<L, string>;
  icons: Record<L, LevelIcon>;
  value: L | null;
  onChange: (level: L) => void;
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
 * A few levels as a radio group (the mood, the sleep quality, the energy;
 * doc 02 §6.21, §11): arrows move and pick, one tab stop (the picked level,
 * or the first). The visible label names each option: no aria-label or
 * title, so the level never lands in a click selector (Sentry breadcrumbs).
 *
 * Motion: the highlight slides to the picked level on the selection spring
 * and its icon bounces; a press sinks the option. With reduced motion the
 * highlight crossfades in place and the icon only changes colour.
 */
export function LevelPicker<L extends number>({
  levels,
  labels,
  icons,
  value,
  onChange,
  labelledBy,
  compact = false,
  disabled = false,
  arrowsSelect = true,
}: LevelPickerProps<L>) {
  const reduce = useReducedMotion();
  const pillId = `level-pill-${useId()}`;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focused, setFocused] = useState<L | null>(null);
  // Bounce only for a pick made here, not for the value the screen opened with.
  const [picked, setPicked] = useState<L | null>(null);
  const focusable = (arrowsSelect ? null : focused) ?? value ?? levels[0];

  function pick(level: L) {
    setPicked(level);
    onChange(level);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = (index + 1) % levels.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = (index - 1 + levels.length) % levels.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = levels.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    const level = levels[next] as L;
    setFocused(level);
    if (arrowsSelect) pick(level);
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      // Columns of at least 3.25rem: five in a row at 360px, and with large
      // text the levels reflow into fewer columns instead of squeezing.
      className="grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-2"
    >
      {levels.map((level, index) => {
        const Icon: LevelIcon = icons[level];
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
              // A new key replays the bounce on every pick of this icon.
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
              {labels[level]}
            </span>
          </m.button>
        );
      })}
    </div>
  );
}

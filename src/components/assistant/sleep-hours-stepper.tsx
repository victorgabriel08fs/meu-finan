"use client";

import { Minus, Plus } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useId, useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import {
  formatSleepDuration,
  SLEEP_MAX_MINUTES,
  SLEEP_STEP_MINUTES,
  sleepDurationSpoken,
  stepSleepMinutes,
} from "@/lib/sleep/rules";
import { cn } from "@/lib/utils";
import {
  COUNTER_RISE_PX,
  EASE_STANDARD,
  REDUCED_FADE_MS,
  STEPPER_TICK_MS,
} from "./motion";

const KEY_STEPS: Record<string, number> = {
  ArrowUp: SLEEP_STEP_MINUTES,
  ArrowRight: SLEEP_STEP_MINUTES,
  ArrowDown: -SLEEP_STEP_MINUTES,
  ArrowLeft: -SLEEP_STEP_MINUTES,
  PageUp: 2 * SLEEP_STEP_MINUTES,
  PageDown: -2 * SLEEP_STEP_MINUTES,
};

/**
 * "Horas de sono": a spin button of half hours (0h–16h). Arrows move by half
 * an hour, Page Up/Down by an hour, Home and End to the limits; the − and +
 * buttons do the same with a tap and stay out of the tab order. The number
 * rolls in the direction of the change (up when adding); reduced motion:
 * a crossfade.
 */
export function SleepHoursStepper({
  value,
  onChange,
  compact = false,
  disabled = false,
}: {
  value: number;
  onChange: (minutes: number) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const reduce = useReducedMotion() === true;
  const [shown, setShown] = useState({ value, up: true });
  if (shown.value !== value) setShown({ value, up: value > shown.value });
  const roll = !reduce;
  const offset = shown.up ? COUNTER_RISE_PX : -COUNTER_RISE_PX;

  function change(next: number) {
    if (disabled) return;
    const clamped = stepSleepMinutes(next, 0);
    if (clamped !== value) onChange(clamped);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta = KEY_STEPS[event.key];
    let next: number | null = null;
    if (delta !== undefined) next = value + delta;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = SLEEP_MAX_MINUTES;
    if (next === null) return;
    event.preventDefault();
    change(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-callout font-semibold text-fg">
        Horas de sono
      </p>
      <div className="mx-auto flex w-full max-w-80 items-center gap-2">
        <IconButton
          label="Menos meia hora"
          tabIndex={-1}
          className="bg-surface-2"
          disabled={disabled || value <= 0}
          onClick={() => change(value - SLEEP_STEP_MINUTES)}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        {/* A spin button of half hours: no native element reads "7h30". */}
        <div
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-labelledby={labelId}
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={SLEEP_MAX_MINUTES}
          aria-valuetext={sleepDurationSpoken(value)}
          aria-disabled={disabled || undefined}
          onKeyDown={onKeyDown}
          className={cn(
            "relative grid min-h-11 min-w-0 flex-1 place-items-center overflow-hidden rounded-control text-fg tabular-nums",
            compact ? "text-title-3" : "text-title-2",
          )}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <m.span
              key={value}
              className="[grid-area:1/1]"
              initial={roll ? { y: offset, opacity: 0 } : { opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={roll ? { y: -offset, opacity: 0 } : { opacity: 0 }}
              transition={
                roll
                  ? { duration: STEPPER_TICK_MS / 1000, ease: EASE_STANDARD }
                  : { duration: REDUCED_FADE_MS / 1000 }
              }
            >
              {formatSleepDuration(value)}
            </m.span>
          </AnimatePresence>
        </div>
        <IconButton
          label="Mais meia hora"
          tabIndex={-1}
          className="bg-surface-2"
          disabled={disabled || value >= SLEEP_MAX_MINUTES}
          onClick={() => change(value + SLEEP_STEP_MINUTES)}
        >
          <Plus aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}

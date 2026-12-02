/**
 * Motion of the Assistente (doc 02 §3.8, §6.21): the owner asked for more
 * weight here than elsewhere, always tied to a gesture or a figure, never a
 * loop. With prefers-reduced-motion nothing moves: colours and opacity
 * crossfade instead (REDUCED_FADE_MS). Only transform and opacity animate,
 * except the check-in's collapse (height, once, after it said thanks).
 */
export const EASE_ENTER = [0.05, 0.7, 0.1, 1] as const;
export const EASE_STANDARD = [0.2, 0, 0, 1] as const;
export const EASE_EXIT = [0.3, 0, 0.8, 0.15] as const;

/** The selection spring of doc 02 §3.8 (tab bar, segmented control). */
export const SELECTION_SPRING = {
  type: "spring",
  stiffness: 500,
  damping: 38,
} as const;

/** The picked face's bounce: a little overshoot. */
export const POP_SPRING = {
  type: "spring",
  stiffness: 600,
  damping: 14,
} as const;

/** Tactile press of a mood. */
export const PRESS_SCALE = 0.92;

export const REDUCED_FADE_MS = 120;

/** How long the Início's card says thanks before folding away. */
export const CHECK_IN_THANKS_MS = 1400;
export const CHECK_IN_COLLAPSE_MS = 360;
/** The thanks' ring: one pulse. */
export const CHECK_IN_RING_MS = 700;

/** Bars of "Seus gastos e o humor". */
export const BAR_GROW_MS = 700;
export const BAR_STAGGER_MS = 70;

/** Days of the history: fade with an 8px rise, staggered up to the 10th. */
export const LIST_RISE_PX = 8;
export const LIST_ENTER_MS = 240;
export const LIST_STAGGER_MS = 30;
export const LIST_STAGGER_MAX = 10;
/** The highlight of a row just saved (doc 02 §3.8 "Lista"). */
export const ROW_HIGHLIGHT_MS = 1200;

/** Seconds of delay for the nth item of a staggered group. */
export function staggerDelay(index: number, stepMs: number, max: number) {
  return (Math.min(index, max) * stepMs) / 1000;
}

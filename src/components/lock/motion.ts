/**
 * Motion of the idle lock (doc 02 §3.8): every duration of the lock and the
 * unlock lives here. Only transform and opacity animate. With
 * prefers-reduced-motion everything becomes a 120 ms fade, without movement
 * or scale; the lock on coming back from the background does not even fade
 * (the screen must already be covered on the first frame).
 */
export const EASE_ENTER = [0.05, 0.7, 0.1, 1] as const;
export const EASE_EXIT = [0.3, 0, 0.8, 0.15] as const;
export const EASE_STANDARD = [0.2, 0, 0, 1] as const;

/** The layer fading in when the timer locks a visible screen. */
export const LOCK_ENTER_MS = 240;
/** The card rising into place as it locks. */
export const CARD_RISE_PX = 16;
/** The icon closing (open padlock to closed, scale .9 to 1). */
export const ICON_SWAP_MS = 160;
export const ICON_ENTER_SCALE = 0.9;
/** The icon opening on unlock (1.08 to 1). */
export const ICON_UNLOCK_SCALE = 1.08;
/** The layer leaving after the unlock, the card rising a little. */
export const UNLOCK_EXIT_MS = 240;
export const CARD_EXIT_PX = 8;

export const REDUCED_FADE_MS = 120;

/** How the layer opens: the timer (visible screen) or a return (covered at once). */
export type LockEntrance = "timer" | "return";

/** A wrong PIN: the dots shake sideways (3 cycles), then clear. */
export const PIN_SHAKE_MS = 300;
export const PIN_SHAKE_PX = 6;

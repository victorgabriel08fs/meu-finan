"use client";

import { m, useReducedMotion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  CARD_EXIT_PX,
  CARD_RISE_PX,
  EASE_ENTER,
  EASE_EXIT,
  LOCK_ENTER_MS,
  type LockEntrance,
  REDUCED_FADE_MS,
  UNLOCK_EXIT_MS,
} from "./motion";
import { UnlockPanel, type UnlockPanelProps } from "./unlock-panel";

/**
 * Events the page's layers listen for on the document to dismiss themselves.
 * Clicks still reach the lock's own buttons (React reads `click`), and
 * typing and focus need no listener of theirs here.
 */
const ISOLATED_EVENTS = [
  "pointerdown",
  "mousedown",
  "touchstart",
  "focusin",
  "focusout",
] as const;

type LockOverlayProps = Omit<
  UnlockPanelProps,
  "variant" | "returnTo" | "headingRef" | "headingId" | "animateLock"
> & {
  /** How it opened: the timer fades it in; a return covers the screen at once. */
  entrance: LockEntrance;
  /** The unlock happened: the layer fades out, then calls onClosed. */
  leaving: boolean;
  onClosed: () => void;
};

/**
 * The idle lock over the screen (doc 02 §6.1, §3.10): a modal <dialog> in the
 * top layer, above everything (sheets and toasts included), opaque, that Esc
 * does not close. What is under it stays as it was, typed fields included
 * (WCAG 2.2.5). Rendered only while locked, never on the server.
 */
export function LockOverlay({
  entrance,
  leaving,
  onClosed,
  ...panel
}: LockOverlayProps) {
  const reduce = useReducedMotion() === true;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;

  // The layers under it (Radix sheets, popovers, tips) dismiss themselves
  // on a pointer or focus "outside" them, heard on the document: the Nova
  // transação would close, with what was typed. What happens inside the lock
  // stops at the window, before them. Registered before the dialog opens
  // (layout effects run in order), so its first focus is covered too.
  useLayoutEffect(() => {
    const isolate = (event: Event) => {
      const dialog = dialogRef.current;
      if (
        dialog &&
        event.target instanceof Node &&
        dialog.contains(event.target)
      ) {
        event.stopImmediatePropagation();
      }
    };
    for (const type of ISOLATED_EVENTS) {
      window.addEventListener(type, isolate, { capture: true });
    }
    return () => {
      for (const type of ISOLATED_EVENTS) {
        window.removeEventListener(type, isolate, { capture: true });
      }
    };
  }, []);

  // Synchronous with the render that locked (flushSync on a return), so the
  // first frame back is already covered.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  // Esc never closes it, nor anything under it: Radix's sheets listen for
  // Escape on the document in the capture phase, so it stops at the window,
  // before them (the dialog's own default is prevented too).
  useEffect(() => {
    const swallowEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", swallowEscape, { capture: true });
    return () =>
      window.removeEventListener("keydown", swallowEscape, { capture: true });
  }, []);

  // Some browsers close a modal dialog anyway on a second Esc: it opens
  // again while still locked.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const reopen = () => {
      if (!leavingRef.current && !dialog.open) {
        dialog.showModal();
        headingRef.current?.focus();
      }
    };
    dialog.addEventListener("close", reopen);
    return () => dialog.removeEventListener("close", reopen);
  }, []);

  const fadeMs = reduce ? REDUCED_FADE_MS : LOCK_ENTER_MS;
  const covered = entrance === "return";
  const exitMs = reduce ? REDUCED_FADE_MS : UNLOCK_EXIT_MS;

  return (
    <m.dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => event.preventDefault()}
      // The page under it is inert (top layer); its document-level listeners
      // (shortcuts, dismissable layers) must not hear what happens here
      // either.
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        // pointer-events-auto: an open Radix layer under it (a sheet, a tip)
        // sets pointer-events: none on <body>, which the dialog would inherit.
        "pointer-events-auto m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-bg p-0 text-fg",
        covered && !leaving ? "backdrop:bg-bg" : "backdrop:bg-transparent",
      )}
      initial={covered ? false : { opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={
        leaving
          ? { duration: exitMs / 1000, ease: EASE_EXIT }
          : { duration: fadeMs / 1000, ease: EASE_ENTER }
      }
      onAnimationComplete={() => {
        if (leavingRef.current) onClosed();
      }}
    >
      <div className="flex min-h-full justify-center px-4 sm:items-center pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <m.div
          className="flex w-full max-w-[440px] flex-col"
          initial={reduce ? false : { y: CARD_RISE_PX }}
          animate={{ y: leaving && !reduce ? -CARD_EXIT_PX : 0 }}
          transition={
            leaving
              ? { duration: exitMs / 1000, ease: EASE_EXIT }
              : { duration: LOCK_ENTER_MS / 1000, ease: EASE_ENTER }
          }
        >
          <UnlockPanel
            {...panel}
            variant="overlay"
            headingRef={headingRef}
            headingId={headingId}
            animateLock={!covered && !reduce}
          />
        </m.div>
      </div>
    </m.dialog>
  );
}

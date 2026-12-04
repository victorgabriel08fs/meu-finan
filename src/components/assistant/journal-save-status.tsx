"use client";

import { CloudOff, PenLine } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { savedAtLabel } from "@/lib/journal/labels";
import { JOURNAL_CONFLICT } from "@/lib/journal/messages";
import type { AutosaveState } from "./journal-autosave-state";
import {
  CHECK_DRAW_MS,
  EASE_ENTER,
  POP_SPRING,
  REDUCED_FADE_MS,
  SAVE_STATUS_DELAY_MS,
  SAVE_SWAP_MS,
  SAVED_SETTLE_MS,
} from "./motion";

type Shown = "none" | "saving" | "saved" | "settled" | "error" | "conflict";

/**
 * The autosave indicator, in one cell of fixed height (nothing moves around
 * it): "Salvando…" only when a save takes over SAVE_STATUS_DELAY_MS, "Salvo"
 * with a drawn check that settles into "Salvo às 21:14", "Não salvo" with
 * "Tentar de novo". Screen readers hear only the failures, the recovery, the
 * conflict and `announcement` (never the routine "Salvo").
 */
export function JournalSaveStatus({
  state,
  timeZone,
  announcement,
  onRetry,
}: {
  state: AutosaveState;
  timeZone: string;
  /** Extra message for screen readers ("Página apagada."). */
  announcement: string;
  onRetry: () => void;
}) {
  const reduce = useReducedMotion() === true;
  const [slow, setSlow] = useState(false);
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (state.status !== "saving") {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SAVE_STATUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state.status]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: restarts on each save
  useEffect(() => {
    if (state.status !== "saved") return;
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), SAVED_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [state.status, state.savedAt]);

  let shown: Shown = "none";
  if (state.status === "conflict") shown = "conflict";
  else if (state.status === "error") shown = "error";
  else if (state.status === "saving") shown = slow ? "saving" : "none";
  else if (state.status === "saved") shown = settled ? "settled" : "saved";
  else if (state.status === "idle" && state.revision > 0 && state.savedAt) {
    shown = "settled";
  }

  const savedAt = state.savedAt
    ? savedAtLabel(new Date(state.savedAt), timeZone)
    : "Salvo";
  const fade = { duration: (reduce ? REDUCED_FADE_MS : SAVE_SWAP_MS) / 1000 };

  let spoken = announcement;
  if (state.status === "conflict") spoken = JOURNAL_CONFLICT;
  else if (state.status === "error" && state.attempt === 1) {
    spoken = "Não deu para salvar. Vamos tentar de novo.";
  } else if (state.status === "saved" && state.recovered) {
    spoken = "Salvo de novo.";
  }

  return (
    <div className="flex min-h-11 items-center justify-end">
      <div className="grid h-6 items-center justify-items-end [grid-template-areas:'s']">
        <AnimatePresence initial={false}>
          {shown === "saving" ? (
            <m.span
              key="saving"
              className="flex items-center gap-1.5 text-caption text-fg-2 [grid-area:s]"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ ...fade, ease: EASE_ENTER }}
            >
              <PenLine aria-hidden="true" className="size-4" />
              Salvando…
            </m.span>
          ) : null}
          {shown === "saved" ? (
            <m.span
              key="saved"
              className="flex items-center gap-1.5 text-caption text-fg-2 [grid-area:s]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
            >
              <DrawnCheck reduce={reduce} />
              Salvo
            </m.span>
          ) : null}
          {shown === "settled" ? (
            <m.span
              key="settled"
              className="text-caption text-fg-3 [grid-area:s]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
            >
              {savedAt}
            </m.span>
          ) : null}
          {shown === "error" || shown === "conflict" ? (
            <m.span
              key="error"
              className="flex items-center gap-2 text-caption font-semibold text-warning [grid-area:s]"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={reduce ? fade : { ...POP_SPRING, opacity: fade }}
            >
              <CloudOff aria-hidden="true" className="size-4" />
              Não salvo
              {shown === "error" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onRetry}
                  className="-my-1.5 -mr-2"
                >
                  Tentar de novo
                </Button>
              ) : null}
            </m.span>
          ) : null}
        </AnimatePresence>
      </div>
      <output className="sr-only">{spoken}</output>
    </div>
  );
}

function DrawnCheck({ reduce }: { reduce: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <m.path
        d="M5 12.5l4.5 4.5L19 7.5"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: CHECK_DRAW_MS / 1000, ease: EASE_ENTER }}
      />
    </svg>
  );
}

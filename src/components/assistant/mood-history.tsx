"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Sheet } from "@/components/ui/sheet";
import { MOOD_LABELS } from "@/lib/mood/levels";
import { cn } from "@/lib/utils";
import type { MoodHistoryDay } from "@/server/domain/mood";
import { MoodEntrySheet } from "./mood-entry-sheet";
import { MOOD_ICONS, moodDayLabel } from "./mood-levels-ui";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  POP_SPRING,
  REDUCED_FADE_MS,
  ROW_HIGHLIGHT_MS,
  staggerDelay,
} from "./motion";

/**
 * "Últimos 30 dias" (doc 02 §6.21): one row per day; a tap opens the sheet.
 * The days come in staggered (fade + 8px); a day just saved gets the
 * --primary-soft highlight that fades in 1.2s and its face pops. Reduced
 * motion: one quick fade, no rise or pop; the highlight (opacity) stays.
 */
export function MoodHistory({
  days,
  labelledBy,
}: {
  /** Today first (src/server/domain/mood.ts moodHistory). */
  days: MoodHistoryDay[];
  labelledBy: string;
}) {
  const reduce = useReducedMotion();
  const sheet = useSheetTarget<MoodHistoryDay>();
  const [flash, setFlash] = useState<{ day: string; n: number } | null>(null);
  // Faces pop only on a change after the first paint.
  const [settled, setSettled] = useState(false);
  useEffect(() => setSettled(true), []);
  const today = days[0]?.day ?? "";
  const yesterday = days[1]?.day ?? "";
  const label = (day: string) => moodDayLabel(day, today, yesterday);

  return (
    <>
      <ul
        aria-labelledby={labelledBy}
        className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border"
      >
        {days.map((item, index) => {
          const entry = item.entry;
          const Icon = entry ? MOOD_ICONS[entry.level] : null;
          const flashing = flash?.day === item.day;
          return (
            <m.li
              key={item.day}
              initial={
                reduce ? { opacity: 0 } : { opacity: 0, y: LIST_RISE_PX }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduce
                  ? { duration: REDUCED_FADE_MS / 1000 }
                  : {
                      duration: LIST_ENTER_MS / 1000,
                      ease: EASE_ENTER,
                      delay: staggerDelay(
                        index,
                        LIST_STAGGER_MS,
                        LIST_STAGGER_MAX,
                      ),
                    }
              }
              className="relative"
            >
              {flashing ? (
                <m.span
                  key={flash.n}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-primary-soft"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 0 }}
                  transition={{
                    duration: ROW_HIGHLIGHT_MS / 1000,
                    ease: "easeOut",
                  }}
                />
              ) : null}
              <button
                type="button"
                onClick={() => sheet.show(item)}
                className="relative flex min-h-15 w-full items-center gap-3 px-4 py-2 text-left -outline-offset-2 transition-[background-color,scale] duration-100 hover:bg-surface-2/60 active:scale-[0.99] active:bg-surface-2"
              >
                <m.span
                  key={entry?.level ?? "none"}
                  aria-hidden="true"
                  initial={
                    settled && !reduce ? { scale: 0.6, rotate: -15 } : false
                  }
                  animate={{ scale: 1, rotate: 0 }}
                  transition={POP_SPRING}
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-160",
                    entry
                      ? "bg-primary-soft text-on-primary-soft"
                      : "bg-surface-2 text-fg-3",
                  )}
                >
                  {Icon ? <Icon className="size-5" strokeWidth={1.75} /> : null}
                </m.span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-caption text-fg-3">
                    {label(item.day)}
                  </span>
                  {entry ? (
                    <>
                      <span className="text-body font-semibold text-fg">
                        {MOOD_LABELS[entry.level]}
                      </span>
                      {entry.note ? (
                        <span className="truncate text-callout text-fg-2">
                          {entry.note}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-body text-fg-3">Sem registro</span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-fg-3"
                />
              </button>
            </m.li>
          );
        })}
      </ul>
      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target ? (
          <MoodEntrySheet
            key={sheet.key}
            day={sheet.target.day}
            dayLabel={label(sheet.target.day)}
            entry={sheet.target.entry}
            onDone={sheet.close}
            onSaved={(day) =>
              setFlash((current) => ({ day, n: (current?.n ?? 0) + 1 }))
            }
          />
        ) : null}
      </Sheet>
    </>
  );
}

"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Sheet } from "@/components/ui/sheet";
import {
  ENERGY_LABELS,
  formatSleepDuration,
  SLEEP_QUALITY_PHRASES,
} from "@/lib/sleep/rules";
import { cn } from "@/lib/utils";
import type { SleepHistoryDay } from "@/server/domain/sleep";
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
import { SleepEntrySheet } from "./sleep-entry-sheet";
import { LevelBars, sleepDayLabel } from "./sleep-levels-ui";

/**
 * "Últimos 30 dias" of the sleep: one row per day (the night that ended on
 * it); a tap opens the sheet. As the mood's history: staggered entrance, the
 * highlight of a day just saved and its glyph pops. Reduced motion: one quick
 * fade, no rise or pop; the highlight (opacity) stays.
 */
export function SleepHistory({
  days,
  labelledBy,
  defaultMinutes,
}: {
  /** Today first (src/server/domain/sleep.ts sleepHistory). */
  days: SleepHistoryDay[];
  labelledBy: string;
  /** Where the hours start in the sheet of a day without an entry. */
  defaultMinutes: number;
}) {
  const reduce = useReducedMotion();
  const sheet = useSheetTarget<SleepHistoryDay>();
  const [flash, setFlash] = useState<{ day: string; n: number } | null>(null);
  // Glyphs pop only on a change after the first paint.
  const [settled, setSettled] = useState(false);
  useEffect(() => setSettled(true), []);
  const today = days[0]?.day ?? "";
  const yesterday = days[1]?.day ?? "";
  const label = (day: string) => sleepDayLabel(day, today, yesterday);

  return (
    <>
      <ul
        aria-labelledby={labelledBy}
        className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border"
      >
        {days.map((item, index) => {
          const entry = item.entry;
          const flashing = flash?.day === item.day;
          return (
            <m.li
              key={item.day}
              initial={{ opacity: 0, y: LIST_RISE_PX }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduce
                  ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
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
                  key={entry?.quality ?? "none"}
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
                  {entry ? (
                    <LevelBars level={entry.quality} className="size-5" />
                  ) : null}
                </m.span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-caption text-fg-3">
                    {label(item.day)}
                  </span>
                  {entry ? (
                    <>
                      <span className="text-body font-semibold text-fg tabular-nums">
                        {formatSleepDuration(entry.minutes)}
                      </span>
                      <span className="text-callout text-fg-2">
                        {SLEEP_QUALITY_PHRASES[entry.quality]} · energia{" "}
                        {ENERGY_LABELS[entry.energy].toLowerCase()}
                      </span>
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
          <SleepEntrySheet
            key={sheet.key}
            day={sheet.target.day}
            dayLabel={label(sheet.target.day)}
            entry={sheet.target.entry}
            defaultMinutes={defaultMinutes}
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

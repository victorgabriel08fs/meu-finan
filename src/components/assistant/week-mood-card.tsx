"use client";

import { ChevronRight } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatMoodAverage,
  MOOD_LABELS,
  MOOD_LEVELS,
  type MoodLevel,
} from "@/lib/mood/levels";
import { moodChangeLabel, moodDaysLabel } from "@/lib/weekly-review/labels";
import type { WeekMood } from "@/lib/weekly-review/mood";
import { WEEK_MOOD_MIN_DAYS, type WeekPhase } from "@/lib/weekly-review/week";
import { MOOD_ICONS } from "./mood-levels-ui";
import {
  BAR_GROW_MS,
  COUNTER_RISE_PX,
  COUNTER_TICK_MS,
  DISTRIBUTION_STAGGER_MS,
  EASE_ENTER,
  EASE_STANDARD,
  REDUCED_FADE_MS,
  staggerDelay,
} from "./motion";

/**
 * "Humor" of the week: the average (it rolls when the week changes), how
 * many days have a mood, the week before when both have enough days, and
 * the five levels as bars. One colour for every level: none judges a mood.
 */
export function WeekMoodCard({
  mood,
  previous,
  phase,
}: {
  mood: WeekMood;
  previous: WeekMood;
  phase: WeekPhase;
}) {
  const reduce = useReducedMotion() === true;
  const highest = Math.max(0, ...MOOD_LEVELS.map((l) => mood.distribution[l]));
  const average = mood.average;
  const rounded = (
    average === null ? null : Math.min(5, Math.max(1, Math.round(average)))
  ) as MoodLevel | null;
  const Icon = rounded ? MOOD_ICONS[rounded] : null;
  const compare =
    previous.average !== null &&
    previous.recorded >= WEEK_MOOD_MIN_DAYS &&
    mood.recorded >= WEEK_MOOD_MIN_DAYS;
  return (
    <Card
      role="region"
      aria-labelledby="semana-humor"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="semana-humor">Humor</CardTitle>
      </CardHeader>
      {average === null || !rounded || !Icon ? (
        <div className="flex flex-col">
          <p className="text-body text-fg-2">
            Sem humor registrado nesta semana.
          </p>
          {phase === "current" ? (
            <Link
              href="/assistente/humor"
              className="-mx-1 inline-flex min-h-11 items-center gap-0.5 self-start rounded-control px-1 text-callout font-semibold text-primary"
            >
              Registrar humor
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-2"
            >
              <Icon className="size-7" strokeWidth={1.75} />
            </span>
            <div className="flex min-w-0 flex-col">
              <p className="text-caption text-fg-2">Humor médio</p>
              <p className="flex items-baseline gap-2">
                <span className="relative inline-grid h-[1lh] overflow-hidden text-title-2 text-fg tabular-nums">
                  <AnimatePresence initial={false}>
                    <m.span
                      key={formatMoodAverage(average)}
                      className="[grid-area:1/1]"
                      initial={
                        reduce
                          ? { opacity: 0 }
                          : { opacity: 0, y: COUNTER_RISE_PX }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        reduce
                          ? { opacity: 0 }
                          : { opacity: 0, y: -COUNTER_RISE_PX }
                      }
                      transition={
                        reduce
                          ? { duration: REDUCED_FADE_MS / 1000 }
                          : {
                              duration: COUNTER_TICK_MS / 1000,
                              ease: EASE_STANDARD,
                            }
                      }
                    >
                      {formatMoodAverage(average)}
                    </m.span>
                  </AnimatePresence>
                </span>
                <span className="text-callout text-fg-2">
                  {MOOD_LABELS[rounded]}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-col">
            <p className="text-caption text-fg-2">
              {moodDaysLabel(mood.recorded, mood.elapsed)}
            </p>
            {compare ? (
              <p className="text-caption text-fg-3">
                {moodChangeLabel(previous.average as number)}
              </p>
            ) : null}
          </div>
          <ul className="flex flex-col gap-1.5">
            {[...MOOD_LEVELS].reverse().map((level, index) => {
              const LevelIcon = MOOD_ICONS[level];
              const count = mood.distribution[level];
              const share = highest > 0 ? count / highest : 0;
              return (
                <li key={level} className="flex items-center gap-2">
                  <LevelIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-fg-2"
                    strokeWidth={1.75}
                  />
                  <span className="sr-only">{`${MOOD_LABELS[level]}: `}</span>
                  <span
                    aria-hidden="true"
                    className="block h-1.5 flex-1 overflow-hidden rounded-chip bg-surface-2"
                  >
                    <m.span
                      className="block h-full origin-left rounded-chip bg-primary"
                      style={{ width: `${share * 100}%` }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={
                        reduce
                          ? { duration: 0 }
                          : {
                              duration: BAR_GROW_MS / 1000,
                              ease: EASE_ENTER,
                              delay: staggerDelay(
                                index,
                                DISTRIBUTION_STAGGER_MS,
                                5,
                              ),
                            }
                      }
                    />
                  </span>
                  <span className="w-4 text-right text-caption text-fg-2 tabular-nums">
                    {count}
                    <span className="sr-only">
                      {count === 1 ? " dia" : " dias"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

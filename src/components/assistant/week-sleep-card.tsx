"use client";

import { ChevronRight } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { dayOfWeek, parse } from "@/lib/finance/dates";
import { WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/habits/labels";
import {
  ENERGY_LABELS,
  formatSleepAverage,
  formatSleepDuration,
  nearestSleepLevel,
} from "@/lib/sleep/rules";
import { sleepChangeLabel, sleepNightsLabel } from "@/lib/weekly-review/labels";
import type { WeekSleep } from "@/lib/weekly-review/sleep";
import { WEEK_MOOD_MIN_DAYS, type WeekPhase } from "@/lib/weekly-review/week";
import {
  COUNTER_RISE_PX,
  COUNTER_TICK_MS,
  EASE_ENTER,
  EASE_STANDARD,
  REDUCED_FADE_MS,
  SLEEP_BAR_GROW_MS,
  STRIP_COLUMN_STAGGER_MS,
  staggerDelay,
} from "./motion";

/** Bars reach the top at 10h. */
const BAR_TOP_MINUTES = 600;

/**
 * "Sono e energia" of the week: the average sleep per night (it rolls when
 * the week changes), how many nights were recorded, the change from the week
 * before when both have enough nights, the usual energy and one bar per day.
 * One colour for every bar: none judges a night.
 */
export function WeekSleepCard({
  sleep,
  previous,
  phase,
  days,
}: {
  sleep: WeekSleep;
  previous: WeekSleep;
  phase: WeekPhase;
  /** The 7 days of the week, Monday first. */
  days: readonly string[];
}) {
  const reduce = useReducedMotion() === true;
  const average = sleep.averageMinutes;
  const compare =
    average !== null &&
    previous.averageMinutes !== null &&
    previous.recorded >= WEEK_MOOD_MIN_DAYS &&
    sleep.recorded >= WEEK_MOOD_MIN_DAYS;
  return (
    <Card
      role="region"
      aria-labelledby="semana-sono"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="semana-sono">Sono e energia</CardTitle>
      </CardHeader>
      {average === null ? (
        <div className="flex flex-col">
          <p className="text-body text-fg-2">
            Sem sono registrado nesta semana.
          </p>
          {phase === "current" ? (
            <Link
              href="/assistente/sono"
              className="-mx-1 inline-flex min-h-11 items-center gap-0.5 self-start rounded-control px-1 text-callout font-semibold text-primary"
            >
              Registrar a noite
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-col">
            <p className="text-caption text-fg-2">Média de sono</p>
            <p className="flex items-baseline gap-2">
              <span className="relative inline-grid h-[1lh] overflow-hidden text-title-2 text-fg tabular-nums">
                <AnimatePresence initial={false}>
                  <m.span
                    key={formatSleepAverage(average)}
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
                    {formatSleepAverage(average)}
                  </m.span>
                </AnimatePresence>
              </span>
              <span className="text-callout text-fg-2">por noite</span>
            </p>
          </div>
          <div className="flex flex-col">
            <p className="text-caption text-fg-2">
              {sleepNightsLabel(sleep.recorded, sleep.elapsed)}
            </p>
            {compare ? (
              <p className="text-caption text-fg-3">
                {sleepChangeLabel(
                  Math.round(average - (previous.averageMinutes as number)),
                )}
              </p>
            ) : null}
            {sleep.averageEnergy !== null ? (
              <p className="text-caption text-fg-3">
                Energia média:{" "}
                {ENERGY_LABELS[
                  nearestSleepLevel(sleep.averageEnergy)
                ].toLowerCase()}
              </p>
            ) : null}
          </div>
          <ul className="grid grid-cols-7 gap-1">
            {days.map((day, index) => {
              const minutes = sleep.byDay[index] ?? null;
              const weekday = dayOfWeek(parse(day));
              const share =
                minutes === null ? 0 : Math.min(1, minutes / BAR_TOP_MINUTES);
              return (
                <li
                  key={day}
                  className="flex min-w-0 flex-col items-center gap-1"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-16 w-full items-end justify-center"
                  >
                    {minutes === null ? (
                      <span className="block h-0.5 w-3 rounded-full bg-surface-2" />
                    ) : (
                      <m.span
                        className="block w-3 origin-bottom rounded-t-sm bg-primary"
                        style={{ height: `${Math.max(6, share * 100)}%` }}
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={
                          reduce
                            ? { duration: 0 }
                            : {
                                duration: SLEEP_BAR_GROW_MS / 1000,
                                ease: EASE_ENTER,
                                delay: staggerDelay(
                                  index,
                                  STRIP_COLUMN_STAGGER_MS,
                                  7,
                                ),
                              }
                        }
                      />
                    )}
                  </span>
                  <span aria-hidden="true" className="text-caption text-fg-3">
                    {WEEKDAY_SHORT[weekday]}
                  </span>
                  <span className="sr-only">
                    {`${WEEKDAY_NAMES[weekday].slice(0, 3)}: ${
                      minutes === null
                        ? "sem registro"
                        : formatSleepDuration(minutes)
                    }`}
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

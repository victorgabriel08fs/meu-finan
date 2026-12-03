"use client";

import { Sprout } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { HabitSummary } from "@/server/domain/habits";
import { CheckMark } from "./habit-check-button";
import { HabitIcon } from "./habit-icon";
import {
  ALL_DONE_PULSE_MS,
  CHECK_IN_COLLAPSE_MS,
  CHECK_IN_THANKS_MS,
  EASE_ENTER,
  EASE_EXIT,
  EASE_STANDARD,
  POP_SPRING,
  REDUCED_FADE_MS,
  THANKS_SHRINK_MS,
} from "./motion";
import { HabitChecksProvider, useHabitChecks } from "./use-habit-checks";

/** The page's flex gap above the card (gap-4): folded in with the card. */
const GAP_PX = 16;
/** Chips shown; the rest is a "+N" link to the list. */
const CHIPS_MAX = 4;

/**
 * "Hábitos de hoje" on the Início, only while a habit of today is pending:
 * one tap per habit. When the last one is done the card says thanks (the
 * sprout pops inside one pulse) and folds away, as the mood's check-in;
 * with reduced motion the thanks crossfade in and the card fades out.
 */
export function HabitsCheckInCard({
  today,
  habits,
}: {
  today: string;
  /** Today's habits, done ones included. */
  habits: HabitSummary[];
}) {
  return (
    <HabitChecksProvider today={today}>
      <CheckIn habits={habits} />
    </HabitChecksProvider>
  );
}

function CheckIn({ habits }: { habits: HabitSummary[] }) {
  const titleId = useId();
  const reduce = useReducedMotion() === true;
  const checks = useHabitChecks();
  const rows = habits.map((habit) => ({ habit, stats: checks.statsOf(habit) }));
  const allDone = rows.every((row) => row.stats.doneToday);
  // Thanks only after something was pending on this screen.
  const [armed, setArmed] = useState(!allDone);
  const [phase, setPhase] = useState<"idle" | "thanks" | "gone">("idle");
  if (!allDone && !armed) setArmed(true);
  if (allDone && armed && phase === "idle") setPhase("thanks");

  useEffect(() => {
    if (phase !== "thanks") return;
    const timer = setTimeout(() => setPhase("gone"), CHECK_IN_THANKS_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const visible =
    phase === "thanks" || (phase === "idle" && rows.length > 0 && !allDone);
  const thanking = phase === "thanks";
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const shown = rows.slice(0, CHIPS_MAX);
  const more = rows.length - shown.length;

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <m.div
          key="habits-check-in"
          className="overflow-hidden"
          exit={
            reduce
              ? {
                  opacity: 0,
                  height: 0,
                  marginBottom: -GAP_PX,
                  transition: {
                    opacity: fade,
                    height: { ...fade, delay: fade.duration },
                    marginBottom: { ...fade, delay: fade.duration },
                  },
                }
              : {
                  opacity: 0,
                  height: 0,
                  marginBottom: -GAP_PX,
                  transition: {
                    duration: CHECK_IN_COLLAPSE_MS / 1000,
                    ease: EASE_EXIT,
                  },
                }
          }
        >
          <Card
            role="region"
            aria-labelledby={titleId}
            className="grid [grid-template-areas:'stack']"
          >
            {/* The habits and the thanks share one cell. The habits fade, then
                their height eases down to the thanks' (never a jump), so the
                card is not left mostly empty before it folds. */}
            <m.div
              className="flex flex-col gap-2 overflow-hidden [grid-area:stack]"
              animate={{
                opacity: thanking ? 0 : 1,
                height: thanking ? 0 : "auto",
              }}
              initial={false}
              transition={
                reduce
                  ? { ...fade, height: { ...fade, delay: fade.duration } }
                  : {
                      duration: 0.16,
                      ease: EASE_EXIT,
                      height: {
                        duration: THANKS_SHRINK_MS / 1000,
                        ease: EASE_STANDARD,
                        delay: 0.12,
                      },
                    }
              }
              aria-hidden={thanking || undefined}
              inert={thanking || undefined}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h2 id={titleId} className="text-headline text-fg">
                  Hábitos de hoje
                </h2>
                <Link
                  href="/assistente/habitos"
                  className="-mr-1 inline-flex min-h-11 items-center rounded-control px-1 text-callout font-semibold text-primary"
                >
                  Ver todos
                </Link>
              </div>
              <ul className="flex flex-wrap gap-2">
                {shown.map(({ habit, stats }) => (
                  <li key={habit.id} className="flex min-w-0 max-w-full">
                    {/* biome-ignore lint/a11y/useSemanticElements: a styled checkbox that animates */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={stats.doneToday}
                      aria-label={habit.name}
                      aria-busy={
                        checks.isBusy(habit.id, checks.today) || undefined
                      }
                      onClick={() =>
                        checks.setDone(habit, checks.today, !stats.doneToday)
                      }
                      className={cn(
                        "flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full border py-1 pr-2 pl-1 transition-[scale,background-color,border-color] duration-100 ease-standard active:scale-97 motion-reduce:active:scale-100 motion-reduce:active:bg-surface-3",
                        stats.doneToday
                          ? "border-transparent bg-surface-2"
                          : "border-border bg-surface",
                      )}
                    >
                      <HabitIcon
                        icon={habit.icon}
                        color={habit.color}
                        size="sm"
                      />
                      <span className="min-w-0 truncate text-callout font-semibold text-fg">
                        {habit.name}
                      </span>
                      <CheckMark
                        checked={stats.doneToday}
                        color={habit.color}
                        size="sm"
                      />
                    </button>
                  </li>
                ))}
                {more > 0 ? (
                  <li className="flex">
                    <Link
                      href="/assistente/habitos"
                      aria-label={`Mais ${more} ${more === 1 ? "hábito" : "hábitos"}`}
                      className="flex min-h-11 items-center rounded-full border border-border px-3 text-callout font-semibold text-primary"
                    >
                      +{more}
                    </Link>
                  </li>
                ) : null}
              </ul>
            </m.div>
            {thanking ? <Thanks reduce={reduce} /> : null}
          </Card>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}

function Thanks({ reduce }: { reduce: boolean }) {
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <m.div
      role="status"
      className="flex items-center justify-center gap-4 [grid-area:stack]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduce ? fade : { duration: 0.2, delay: 0.08 }}
    >
      <span aria-hidden="true" className="relative flex size-14 shrink-0">
        {reduce ? null : (
          <m.span
            className="absolute inset-0 rounded-full bg-primary-soft"
            initial={{ scale: 1, opacity: 0.9 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{
              duration: ALL_DONE_PULSE_MS / 1000,
              ease: EASE_ENTER,
            }}
          />
        )}
        <m.span
          className="relative flex size-14 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
          initial={reduce ? false : { scale: 0.5, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={POP_SPRING}
        >
          <Sprout className="size-8" strokeWidth={1.75} />
        </m.span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-headline text-fg">Tudo feito hoje.</span>
        <span className="text-callout text-fg-2">Bom trabalho.</span>
      </span>
    </m.div>
  );
}

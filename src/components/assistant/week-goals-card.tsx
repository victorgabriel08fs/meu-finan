"use client";

import { Check, ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { weekdayDateLabel } from "@/lib/format/date";
import { localDayOf } from "@/lib/format/datetime";
import { goalDeadlineLabel } from "@/lib/personal-goals/labels";
import { AREA_META } from "@/lib/personal-goals/rules";
import { cn } from "@/lib/utils";
import { stepsDoneLabel } from "@/lib/weekly-review/labels";
import type { GoalsWeekActivity } from "@/server/domain/personal-goals";
import { habitDiscClass } from "./habit-colors";
import {
  celebrationSparks,
  EASE_ENTER,
  SPARK_COUNT,
  SPARK_DISTANCE_PX,
  SPARK_MS,
} from "./motion";
import { PersonalGoalIcon } from "./personal-goal-icon";

const STEPS_SHOWN = 8;
const SPARKS = celebrationSparks(SPARK_COUNT, SPARK_DISTANCE_PX);

const linkClass =
  "-mx-1 inline-flex min-h-11 items-center gap-0.5 self-start rounded-control px-1 text-callout font-semibold text-primary";

/** Sparks from an icon, once, when it scrolls into view (none reduced). */
function Sparks({ color }: { color: string }) {
  const reduce = useReducedMotion() === true;
  if (reduce) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
    >
      {SPARKS.map((spark, i) => (
        <m.span
          key={`${spark.x}-${spark.y}`}
          className={cn(
            "absolute size-1.5 rounded-full",
            i % 2 === 0 ? "bg-primary" : habitDiscClass(color),
          )}
          initial={{ x: 0, y: 0, scale: 1, opacity: 0 }}
          whileInView={{
            x: spark.x,
            y: spark.y,
            scale: 0.4,
            opacity: [1, 0],
          }}
          viewport={{ once: true }}
          transition={{
            duration: SPARK_MS / 1000,
            ease: EASE_ENTER,
            delay: spark.delay,
          }}
        />
      ))}
    </span>
  );
}

/**
 * "Metas" of the week: goals completed (with sparks in a recent week), the
 * steps done with their goal and day and, in the current week, the deadlines
 * of the next one.
 */
export function WeekGoalsCard({
  goals,
  today,
  timeZone,
  showDeadlines,
  celebrate,
}: {
  goals: GoalsWeekActivity;
  today: string;
  timeZone: string;
  showDeadlines: boolean;
  /** The current week or the one before: the first goal done sparkles. */
  celebrate: boolean;
}) {
  const empty =
    goals.completed.length === 0 &&
    goals.steps.length === 0 &&
    (!showDeadlines || goals.deadlines.length === 0);
  const more = goals.steps.length - STEPS_SHOWN;
  return (
    <Card
      role="region"
      aria-labelledby="semana-metas"
      className="flex flex-col gap-3"
    >
      <CardHeader className="mb-0">
        <CardTitle id="semana-metas">Metas</CardTitle>
      </CardHeader>
      {empty ? (
        <div className="flex flex-col">
          <p className="text-body text-fg-2">
            Nenhuma etapa concluída nesta semana.
          </p>
          <Link href="/assistente/metas" className={linkClass}>
            Ver metas
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      ) : null}
      {goals.completed.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-caption font-semibold text-fg-2">
            Metas concluídas
          </h3>
          <ul className="flex flex-col">
            {goals.completed.map((goal, index) => (
              <li key={goal.id}>
                <Link
                  href={`/assistente/metas/${goal.id}`}
                  className="-mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 py-1 transition-colors hover:bg-surface-2"
                >
                  <span className="relative flex">
                    <PersonalGoalIcon area={goal.area} size="sm" />
                    {celebrate && index === 0 ? (
                      <Sparks color={AREA_META[goal.area].color} />
                    ) : null}
                  </span>
                  <span className="min-w-0 text-callout break-words text-fg">
                    {goal.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {goals.steps.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-caption font-semibold text-fg-2">
            {stepsDoneLabel(goals.steps.length)}
          </h3>
          <ul className="flex flex-col gap-2">
            {goals.steps.slice(0, STEPS_SHOWN).map((step) => (
              <li key={step.id} className="flex items-start gap-2">
                <Check
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  strokeWidth={2.5}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="text-callout break-words text-fg">
                    {step.title}
                  </span>
                  <span className="text-caption text-fg-3">
                    {`${step.goalName} · ${weekdayDateLabel(localDayOf(step.doneAt, timeZone))}`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {more > 0 ? (
            <p className="text-caption text-fg-2">{`e mais ${more}`}</p>
          ) : null}
        </div>
      ) : null}
      {showDeadlines && goals.deadlines.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-caption font-semibold text-fg-2">
            Prazos na próxima semana
          </h3>
          <ul className="flex flex-col">
            {goals.deadlines.map((goal) => (
              <li key={goal.id}>
                <Link
                  href={`/assistente/metas/${goal.id}`}
                  className="-mx-2 flex min-h-11 flex-wrap items-center gap-x-3 rounded-xl px-2 py-1 transition-colors hover:bg-surface-2"
                >
                  <PersonalGoalIcon area={goal.area} size="sm" />
                  <span className="min-w-0 flex-1 text-callout break-words text-fg">
                    {goal.name}
                  </span>
                  <span className="text-caption text-fg-2">
                    {goalDeadlineLabel(
                      {
                        status: "active",
                        deadline: goal.deadline,
                        completedOn: null,
                      },
                      today,
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

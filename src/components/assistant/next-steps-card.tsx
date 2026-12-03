"use client";

import { ChevronRight, Plus } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import {
  deadlineStatusLabel,
  deadlineWarns,
} from "@/lib/personal-goals/labels";
import {
  deadlineStatus,
  goalProgress,
  nextStep,
} from "@/lib/personal-goals/progress";
import { AREA_META } from "@/lib/personal-goals/rules";
import { cn } from "@/lib/utils";
import { completePersonalGoalAction } from "@/server/actions/personal-goals";
import type { GoalOption } from "@/server/domain/goals";
import type { PersonalGoal } from "@/server/domain/personal-goals";
import { GoalCelebration } from "./goal-celebration";
import { GoalProgressBar, StepsCount } from "./goal-progress-bar";
import { HabitCheckButton } from "./habit-check-button";
import {
  CARD_EXIT_MS,
  CELEBRATE_MS,
  COUNTER_RISE_PX,
  EASE_EXIT,
  EASE_STANDARD,
  NEXT_STEP_SWAP_DELAY_MS,
  NEXT_STEP_SWAP_MS,
  REDUCED_FADE_MS,
  SELECTION_SPRING,
} from "./motion";
import { PersonalGoalIcon } from "./personal-goal-icon";
import { PersonalGoalSheet } from "./personal-goal-sheet";
import { StepChecksProvider, useStepChecks } from "./use-step-checks";

type Leaving = { goal: PersonalGoal; index: number; play: number };

/**
 * "Próximos passos" on the Assistente: up to 3 active goals (overdue, then
 * by deadline, then the rest), each with its bar and its next step, marked
 * right there. When every step is done, "Concluir meta" celebrates in place
 * and the goal leaves; the server's refresh already took it out, so a local
 * copy stays for CELEBRATE_MS.
 */
export function NextStepsCard(props: {
  today: string;
  goals: PersonalGoal[];
  activeCount: number;
  doneCount: number;
  total: number;
  financialOptions: readonly GoalOption[];
}) {
  return (
    <StepChecksProvider>
      <NextSteps {...props} />
    </StepChecksProvider>
  );
}

function NextSteps({
  today,
  goals,
  activeCount,
  doneCount,
  total,
  financialOptions,
}: {
  today: string;
  goals: PersonalGoal[];
  activeCount: number;
  doneCount: number;
  total: number;
  financialOptions: readonly GoalOption[];
}) {
  const titleId = useId();
  const reduce = useReducedMotion() === true;
  const checks = useStepChecks();
  const sheet = useSheetTarget<true>();
  const [leaving, setLeaving] = useState<Leaving[]>([]);
  const plays = useRef(0);

  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = setTimeout(
      () => setLeaving((current) => current.slice(1)),
      CELEBRATE_MS,
    );
    return () => clearTimeout(timer);
  }, [leaving]);

  const shown = [...goals];
  for (const entry of leaving) {
    if (shown.some((goal) => goal.id === entry.goal.id)) continue;
    shown.splice(Math.min(entry.index, shown.length), 0, entry.goal);
  }
  const playOf = (id: string) =>
    leaving.find((entry) => entry.goal.id === id)?.play ?? 0;
  const more = activeCount - goals.length;

  // Celebrates at once (the gesture's answer) and keeps the goal on screen
  // while the refresh takes it out; a refusal puts it back.
  async function complete(goal: PersonalGoal) {
    const index = shown.findIndex((each) => each.id === goal.id);
    plays.current += 1;
    const play = plays.current;
    setLeaving((current) => [...current, { goal, index, play }]);
    checks.announce("Meta concluída.");
    let failure: string | null;
    try {
      failure = actionErrorMessage(
        await completePersonalGoalAction({ id: goal.id }),
      );
    } catch {
      failure = NETWORK_ERROR;
    }
    if (failure) {
      toast(failure);
      checks.announce("");
      setLeaving((current) =>
        current.filter((entry) => entry.goal.id !== goal.id),
      );
    }
  }

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <div className="flex min-w-0 flex-[1_1_9rem] flex-col">
          <h2 id={titleId} className="text-headline text-fg">
            Próximos passos
          </h2>
          {total === 0 ? (
            <p className="text-callout text-pretty text-fg-2">
              Que meta você quer alcançar? Um curso, uma certificação, um livro:
              divida em etapas e acompanhe aqui.
            </p>
          ) : shown.length === 0 ? (
            <p className="text-callout text-fg-2">Nenhuma meta ativa.</p>
          ) : null}
        </div>
        {total > 0 ? (
          <Link
            href="/assistente/metas"
            // Centred on the title's line (44px target, 22px line).
            className="-my-[0.6875rem] -mr-1 inline-flex min-h-11 shrink-0 items-center rounded-control px-1 text-callout font-semibold text-primary"
          >
            Ver metas
          </Link>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="max-w-full shrink"
            onClick={() => sheet.show(true)}
          >
            <Plus aria-hidden="true" />
            Criar meta
          </Button>
          {doneCount > 0 ? (
            <Button variant="ghost" className="max-w-full shrink" asChild>
              <Link href="/assistente/metas">Ver concluídas</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="-mx-1 flex flex-col [&>li+li]:border-t [&>li+li]:border-border">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((goal) => (
              <m.li
                key={goal.id}
                layout={reduce ? false : "position"}
                className="bg-surface px-1 py-2"
                exit={
                  reduce
                    ? {
                        opacity: 0,
                        transition: { duration: REDUCED_FADE_MS / 1000 },
                      }
                    : {
                        opacity: 0,
                        scale: 0.96,
                        transition: {
                          duration: CARD_EXIT_MS / 1000,
                          ease: EASE_EXIT,
                        },
                      }
                }
                transition={{ layout: SELECTION_SPRING }}
              >
                <HubItem
                  goal={goal}
                  today={today}
                  play={playOf(goal.id)}
                  onComplete={() => void complete(goal)}
                />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {more > 0 ? (
        <Link
          href="/assistente/metas"
          className="inline-flex min-h-11 items-center gap-1 self-start rounded-control text-caption font-semibold text-primary"
        >
          {more === 1 ? "+1 meta" : `+${more} metas`}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target ? (
          <PersonalGoalSheet
            key={sheet.key}
            today={today}
            goal={null}
            financialOptions={financialOptions}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </Card>
  );
}

function HubItem({
  goal,
  today,
  play,
  onComplete,
}: {
  goal: PersonalGoal;
  today: string;
  /** > 0 while the goal celebrates on its way out. */
  play: number;
  onComplete: () => void;
}) {
  const reduce = useReducedMotion() === true;
  const checks = useStepChecks();
  const steps = checks.stepsOf(goal);
  const progress = goalProgress(steps);
  const next = nextStep(steps);
  const nextId = next?.id ?? null;
  // The step on screen: it stays a moment after being marked, so the check
  // draws before the next one comes in.
  const [shownId, setShownId] = useState(nextId);
  useEffect(() => {
    if (nextId === shownId) return;
    const timer = setTimeout(
      () => setShownId(nextId),
      reduce ? REDUCED_FADE_MS : NEXT_STEP_SWAP_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [nextId, shownId, reduce]);
  const shownStep = steps.find((step) => step.id === shownId) ?? null;
  const color = AREA_META[goal.area].color;
  const status = deadlineStatus({
    deadline: goal.deadline,
    today,
    status: "active",
    completedOn: null,
  });
  const deadline = deadlineStatusLabel(status, goal.deadline, today);

  const swap = reduce
    ? { duration: REDUCED_FADE_MS / 1000 }
    : { duration: NEXT_STEP_SWAP_MS / 1000, ease: EASE_STANDARD };
  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: COUNTER_RISE_PX };
  const leave = reduce ? { opacity: 0 } : { opacity: 0, y: -COUNTER_RISE_PX };

  let cell: { key: string; node: ReactNode } | null = null;
  if (play > 0) {
    cell = {
      key: "done",
      node: <Badge tone="primary">Concluída</Badge>,
    };
  } else if (shownStep) {
    cell = {
      key: shownStep.id,
      node: (
        <span className="flex w-full items-center gap-2">
          <HabitCheckButton
            checked={shownStep.done}
            color={color}
            label={shownStep.title}
            busy={checks.isBusy(shownStep.id)}
            onCheckedChange={(done) => checks.setDone(goal, shownStep, done)}
          />
          <span className="line-clamp-2 min-w-0 flex-1 text-fg">
            <span className="font-semibold">Próximo:</span> {shownStep.title}
          </span>
        </span>
      ),
    };
  } else if (progress.total > 0) {
    cell = {
      key: "complete",
      node: (
        <Button
          variant="secondary"
          size="sm"
          className="max-w-full shrink self-start"
          onClick={onComplete}
        >
          Concluir meta
        </Button>
      ),
    };
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="relative inline-flex">
          <PersonalGoalIcon area={goal.area} />
          <GoalCelebration play={play} color={color} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link
            href={`/assistente/metas/${goal.id}`}
            className="line-clamp-2 text-body font-semibold break-words hyphens-auto text-fg"
          >
            {goal.name}
          </Link>
          <GoalProgressBar
            done={progress.done}
            total={progress.total}
            label={goal.name}
          />
          <span className="flex flex-wrap gap-x-2 text-caption text-fg-2">
            <StepsCount done={progress.done} total={progress.total} />
            {deadline ? (
              <span
                className={cn(
                  deadlineWarns(status) && "font-semibold text-warning",
                )}
              >
                {deadline}
              </span>
            ) : null}
          </span>
        </div>
      </div>
      {progress.total === 0 && play === 0 ? (
        <p className="text-callout text-pretty text-fg-2">
          Adicione etapas para ver o próximo passo.{" "}
          <Link
            href={`/assistente/metas/${goal.id}`}
            className="inline-flex min-h-11 items-center font-semibold text-primary"
          >
            Adicionar
          </Link>
        </p>
      ) : (
        // One cell of fixed height (2 lines reserved): swapping the step,
        // the button or the badge never moves what is below.
        <div className="grid min-h-[max(2.75rem,calc(2lh+0.5rem))] items-center text-callout">
          <AnimatePresence initial={false}>
            {cell ? (
              <m.div
                key={cell.key}
                className="flex w-full [grid-area:1/1]"
                initial={enter}
                animate={{ opacity: 1, y: 0 }}
                exit={leave}
                transition={swap}
              >
                {cell.node}
              </m.div>
            ) : null}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

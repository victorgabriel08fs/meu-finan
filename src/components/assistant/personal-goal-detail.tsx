"use client";

import { ArrowUpDown, Pencil } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { afterSheetsClose } from "@/components/ui/use-back-to-close";
import {
  areaLabel,
  completedLabel,
  deadlineStatusLabel,
  deadlineWarns,
  paceLabel,
  stepsLabel,
} from "@/lib/personal-goals/labels";
import {
  allStepsDone,
  deadlineStatus,
  goalPace,
  goalProgress,
} from "@/lib/personal-goals/progress";
import { AREA_META } from "@/lib/personal-goals/rules";
import { cn } from "@/lib/utils";
import {
  completePersonalGoalAction,
  reopenPersonalGoalAction,
} from "@/server/actions/personal-goals";
import type { GoalOption } from "@/server/domain/goals";
import type {
  PersonalGoal,
  PersonalGoalStep,
} from "@/server/domain/personal-goals";
import { GoalCelebration } from "./goal-celebration";
import { GoalProgressRing } from "./goal-progress-ring";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  POP_SPRING,
  REDUCED_FADE_MS,
  ROW_HIGHLIGHT_MS,
  SELECTION_SPRING,
  staggerDelay,
} from "./motion";
import { PersonalGoalIcon } from "./personal-goal-icon";
import { PersonalGoalSheet, restorePersonalGoal } from "./personal-goal-sheet";
import { StepAddForm } from "./step-add-form";
import { StepRow } from "./step-row";
import { StepSheet } from "./step-sheet";
import { StepsOrderSheet } from "./steps-order-sheet";
import { StepChecksProvider, useStepChecks } from "./use-step-checks";

type SheetTarget =
  | { kind: "goal" }
  | { kind: "step"; step: PersonalGoalStep }
  | { kind: "order" };

/**
 * The detail of a personal goal: area, deadline and pace, the ring of its
 * steps, the steps themselves (marked, added, renamed, deleted, reordered),
 * the financial goal it points at (`children`, server-rendered) and
 * "Concluir meta". A done or archived goal shows its steps read-only.
 */
export function PersonalGoalDetailView(props: {
  today: string;
  goal: PersonalGoal;
  financialOptions: readonly GoalOption[];
  children?: ReactNode;
}) {
  return (
    <StepChecksProvider>
      <Detail {...props} />
    </StepChecksProvider>
  );
}

function Detail({
  today,
  goal,
  financialOptions,
  children,
}: {
  today: string;
  goal: PersonalGoal;
  financialOptions: readonly GoalOption[];
  children?: ReactNode;
}) {
  const stepsTitleId = useId();
  const router = useRouter();
  const reduce = useReducedMotion() === true;
  const checks = useStepChecks();
  const sheet = useSheetTarget<SheetTarget>();
  const [play, setPlay] = useState(0);
  // Deleted here: once the sheet has stepped back, leave for the list.
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    if (!deleted || sheet.isOpen) return;
    afterSheetsClose(() => router.replace("/assistente/metas"));
  }, [deleted, sheet.isOpen, router]);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const highlight = (id: string) =>
    setFlash((current) => ({ id, n: (current?.n ?? 0) + 1 }));
  // "Concluir meta" answers at once: the goal reads as done (and celebrates)
  // while the server confirms; a refusal puts it back.
  const [optimisticDone, setOptimisticDone] = useState(false);
  if (optimisticDone && goal.status !== "active") setOptimisticDone(false);
  const view: PersonalGoal =
    optimisticDone && goal.status === "active"
      ? { ...goal, status: "done", completedOn: today }
      : goal;
  const steps = checks.stepsOf(goal);
  const progress = goalProgress(steps);
  const active = view.status === "active";
  // The header's status line as if active (deadline and pace) and as done or
  // archived (badge): both laid out in one cell, only one visible, so
  // completing never changes the header's height.
  const status = deadlineStatus({
    deadline: goal.deadline,
    today,
    status: "active",
    completedOn: null,
  });
  const deadlineText = deadlineStatusLabel(status, goal.deadline, today);
  const pace = goalPace({
    startedOn: goal.startedOn,
    deadline: goal.deadline,
    today,
    ratio: progress.ratio,
  });
  const color = AREA_META[goal.area].color;
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  async function reopen() {
    try {
      const failure = actionErrorMessage(
        await reopenPersonalGoalAction({ id: goal.id }),
      );
      toast(failure ?? `Meta “${goal.name}” reaberta.`);
    } catch {
      toast(NETWORK_ERROR);
    }
  }

  return (
    <>
      <PageHeader
        title={goal.name}
        back={{ href: "/assistente/metas", label: "Metas" }}
        actions={
          goal.status === "archived" ? undefined : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => sheet.show({ kind: "goal" })}
            >
              <Pencil aria-hidden="true" />
              Editar
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <PersonalGoalIcon
          area={goal.area}
          size="lg"
          neutral={view.status === "archived"}
        />
        <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-1">
          <span className="text-body text-fg">{areaLabel(goal.area)}</span>
          <span className="grid">
            <m.span
              aria-hidden={active ? undefined : true}
              className={cn(
                "flex flex-col gap-1 [grid-area:1/1]",
                !active && "invisible",
              )}
              initial={false}
              animate={{ opacity: active ? 1 : 0 }}
              transition={reduce ? fade : { duration: 0.2 }}
            >
              {deadlineText ? (
                <span
                  className={cn(
                    "text-callout",
                    deadlineWarns(status)
                      ? "font-semibold text-warning"
                      : "text-fg-2",
                  )}
                >
                  {deadlineText}
                </span>
              ) : null}
              {pace ? (
                <span
                  className={cn(
                    "text-caption",
                    pace === "behind" ? "text-warning" : "text-fg-2",
                  )}
                >
                  {paceLabel(pace)}
                </span>
              ) : null}
            </m.span>
            <m.span
              aria-hidden={active ? true : undefined}
              className={cn(
                "flex flex-wrap items-center gap-2 self-start [grid-area:1/1]",
                active && "invisible",
              )}
              initial={false}
              animate={{ opacity: active ? 0 : 1 }}
              transition={reduce ? fade : { duration: 0.2 }}
            >
              {view.status === "archived" ? (
                <Badge>Arquivada</Badge>
              ) : (
                <>
                  <Badge tone="primary">Concluída</Badge>
                  <span className="text-caption text-fg-2">
                    {completedLabel(view.completedOn ?? today, today)}
                  </span>
                </>
              )}
            </m.span>
          </span>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2">
        <GoalProgressRing
          done={progress.done}
          total={progress.total}
          completed={view.status === "done"}
        >
          <GoalCelebration play={play} color={color} />
        </GoalProgressRing>
        <span className="text-callout text-fg-2">
          {progress.total === 0
            ? "Sem etapas ainda"
            : stepsLabel(progress.done, progress.total)}
        </span>
      </div>

      <section aria-labelledby={stepsTitleId} className="flex flex-col gap-3">
        {/* min-h-11: the row keeps its height when "Mudar a ordem" goes. */}
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id={stepsTitleId} className="text-headline text-fg">
            Etapas
          </h2>
          {active && steps.length >= 2 ? (
            <Button
              variant="ghost"
              size="sm"
              className="max-w-full shrink"
              onClick={() => sheet.show({ kind: "order" })}
            >
              <ArrowUpDown aria-hidden="true" />
              Mudar a ordem
            </Button>
          ) : null}
        </div>
        {steps.length === 0 ? (
          <p className="text-body text-fg-2">
            {active ? "Que passos levam até aí?" : "Nenhuma etapa."}
          </p>
        ) : (
          <ul className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border">
            <AnimatePresence initial={false}>
              {steps.map((step, index) => (
                <m.li
                  key={step.id}
                  className="relative"
                  layout={reduce ? false : "position"}
                  initial={{ opacity: 0, y: LIST_RISE_PX }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    transition: reduce ? fade : { duration: 0.2 },
                  }}
                  transition={
                    reduce
                      ? { ...fade, y: { duration: 0 } }
                      : {
                          duration: LIST_ENTER_MS / 1000,
                          ease: EASE_ENTER,
                          delay: staggerDelay(
                            index,
                            LIST_STAGGER_MS,
                            LIST_STAGGER_MAX,
                          ),
                          layout: SELECTION_SPRING,
                        }
                  }
                >
                  {flash?.id === step.id ? (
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
                  <div className="relative">
                    <StepRow
                      step={step}
                      color={color}
                      readOnly={!active}
                      busy={checks.isBusy(step.id)}
                      onCheckedChange={(done) =>
                        checks.setDone(goal, step, done)
                      }
                      onEdit={() => sheet.show({ kind: "step", step })}
                    />
                  </div>
                </m.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {active ? (
          <StepAddForm
            goalId={goal.id}
            count={steps.length}
            onAdded={highlight}
          />
        ) : play > 0 ? (
          // Just done here: its space stays (empty) so nothing below or the
          // scroll position moves while it celebrates.
          <div aria-hidden="true" className="invisible" inert>
            <StepAddForm
              goalId={goal.id}
              count={steps.length}
              onAdded={highlight}
            />
          </div>
        ) : null}
      </section>

      {children}

      <div className="flex flex-col gap-3">
        {active ? (
          <CompleteAction
            goal={goal}
            open={progress.total - progress.done}
            allDone={allStepsDone(steps)}
            onStart={() => {
              setOptimisticDone(true);
              setPlay((n) => n + 1);
              checks.announce("Meta concluída.");
            }}
            onFailed={() => {
              setOptimisticDone(false);
              checks.announce("");
            }}
          />
        ) : view.status === "done" ? (
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto sm:self-start"
            onClick={() => void reopen()}
          >
            Reabrir meta
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto sm:self-start"
            onClick={() => void restorePersonalGoal(goal.id, goal.name)}
          >
            Reativar meta
          </Button>
        )}
      </div>

      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target?.kind === "goal" ? (
          <PersonalGoalSheet
            key={sheet.key}
            today={today}
            goal={goal}
            financialOptions={financialOptions}
            onDone={sheet.close}
            onDeleted={() => {
              setDeleted(true);
              sheet.close();
            }}
          />
        ) : sheet.target?.kind === "step" ? (
          <StepSheet
            key={sheet.key}
            step={sheet.target.step}
            onDone={sheet.close}
            onRestored={highlight}
          />
        ) : sheet.target?.kind === "order" ? (
          <StepsOrderSheet
            key={sheet.key}
            goalId={goal.id}
            steps={steps}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </>
  );
}

/**
 * "Concluir meta": primary once every step is done (it pops into place, its
 * box never changes), secondary before; with open steps it asks first,
 * in place. No toast: the celebration and the status region say it.
 */
function CompleteAction({
  goal,
  open,
  allDone,
  onStart,
  onFailed,
}: {
  goal: PersonalGoal;
  open: number;
  allDone: boolean;
  /** Right on the tap: the screen shows the goal done and celebrates. */
  onStart: () => void;
  onFailed: () => void;
}) {
  const reduce = useReducedMotion() === true;
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [popped, setPopped] = useState({ allDone, pop: false });
  if (popped.allDone !== allDone) setPopped({ allDone, pop: allDone });

  async function complete() {
    setPending(true);
    setConfirm(false);
    onStart();
    let failure: string | null;
    try {
      failure = actionErrorMessage(
        await completePersonalGoalAction({ id: goal.id }),
      );
    } catch {
      failure = NETWORK_ERROR;
    }
    setPending(false);
    if (failure) {
      toast(failure);
      onFailed();
    }
  }

  if (confirm) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-card">
        <p className="text-body text-fg">
          {open === 1
            ? "Ainda há 1 etapa aberta. Concluir mesmo assim?"
            : `Ainda há ${open} etapas abertas. Concluir mesmo assim?`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            className="max-w-full shrink"
            loading={pending}
            onClick={() => void complete()}
          >
            Concluir
          </Button>
          <Button
            variant="secondary"
            className="max-w-full shrink"
            disabled={pending}
            onClick={() => setConfirm(false)}
          >
            Voltar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <m.div
      key={allDone ? "ready" : "open"}
      className="flex"
      initial={popped.pop && !reduce ? { scale: 0.9 } : false}
      animate={{ scale: 1 }}
      transition={POP_SPRING}
    >
      <Button
        variant={allDone ? "primary" : "secondary"}
        size="lg"
        className="w-full transition-colors sm:w-auto"
        loading={pending}
        onClick={() => {
          if (open > 0) setConfirm(true);
          else void complete();
        }}
      >
        Concluir meta
      </Button>
    </m.div>
  );
}

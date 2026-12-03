"use client";

import { ArrowUpDown, Flag, Plus } from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  m,
  useReducedMotion,
} from "motion/react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { completedLabel } from "@/lib/personal-goals/labels";
import { PERSONAL_GOAL_LIMIT } from "@/lib/personal-goals/messages";
import {
  PERSONAL_GOAL_TEMPLATES,
  type PersonalGoalTemplate,
} from "@/lib/personal-goals/templates";
import type { GoalOption } from "@/server/domain/goals";
import type { PersonalGoal } from "@/server/domain/personal-goals";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  REDUCED_FADE_MS,
  ROW_HIGHLIGHT_MS,
  SELECTION_SPRING,
  staggerDelay,
} from "./motion";
import { PersonalGoalCard } from "./personal-goal-card";
import { PersonalGoalIcon } from "./personal-goal-icon";
import { PersonalGoalSheet, restorePersonalGoal } from "./personal-goal-sheet";
import { PersonalGoalsOrderSheet } from "./personal-goals-order-sheet";

type SheetTarget =
  | { kind: "goal"; template: PersonalGoalTemplate | null }
  | { kind: "order" };

type Flash = { id: string; n: number } | null;

/**
 * "Metas": the active goals with their steps' bar and next step, "Nova
 * meta", "Mudar a ordem", and the done and archived ones (collapsed). Cards
 * come in staggered (fade + 8px) and slide into a new order; a goal just
 * created or reactivated gets the --primary-soft highlight. Reduced motion:
 * one quick fade, no sliding; the highlight (opacity) stays.
 */
export function PersonalGoalsList({
  today,
  active,
  done,
  archived,
  limitReached,
  financialOptions,
}: {
  today: string;
  active: PersonalGoal[];
  done: PersonalGoal[];
  archived: PersonalGoal[];
  limitReached: boolean;
  financialOptions: readonly GoalOption[];
}) {
  const reduce = useReducedMotion() === true;
  const sheet = useSheetTarget<SheetTarget>();
  const [flash, setFlash] = useState<Flash>(null);
  const [showDone, setShowDone] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const highlight = (id: string) =>
    setFlash((current) => ({ id, n: (current?.n ?? 0) + 1 }));
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const empty =
    active.length === 0 && done.length === 0 && archived.length === 0;

  const create = (
    <Button
      className="max-w-full shrink"
      onClick={() => sheet.show({ kind: "goal", template: null })}
      disabled={limitReached}
    >
      <Plus aria-hidden="true" />
      {active.length === 0 ? "Criar meta" : "Nova meta"}
    </Button>
  );

  return (
    <>
      {empty ? (
        <EmptyState
          className="rounded-2xl bg-surface shadow-card"
          icon={<Flag />}
          title="Que meta você quer alcançar?"
          description="Divida em etapas e veja o progresso a cada passo."
          action={
            <div className="flex flex-col items-center gap-4">
              {create}
              <ul
                aria-label="Sugestões"
                className="flex flex-wrap justify-center gap-2"
              >
                {PERSONAL_GOAL_TEMPLATES.map((template) => (
                  <li key={template.name}>
                    <button
                      type="button"
                      onClick={() => sheet.show({ kind: "goal", template })}
                      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1 text-left text-callout font-semibold text-fg-2 transition-[background-color,color,scale] duration-100 ease-standard hover:text-fg active:scale-97 motion-reduce:active:scale-100"
                    >
                      <PersonalGoalIcon area={template.area} size="sm" />
                      <span className="min-w-0 break-words">
                        {template.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          }
        />
      ) : (
        <section aria-label="Metas ativas" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {create}
            {active.length >= 2 ? (
              <Button
                variant="ghost"
                className="max-w-full shrink"
                onClick={() => sheet.show({ kind: "order" })}
              >
                <ArrowUpDown aria-hidden="true" />
                Mudar a ordem
              </Button>
            ) : null}
          </div>
          {limitReached ? (
            <p className="text-caption text-fg-2">{PERSONAL_GOAL_LIMIT}</p>
          ) : null}
          {active.length === 0 ? (
            <p className="text-body text-fg-2">Nenhuma meta ativa.</p>
          ) : (
            <LayoutGroup>
              <ul className="flex flex-col gap-3">
                {active.map((goal, index) => (
                  <m.li
                    key={goal.id}
                    layout={reduce ? false : "position"}
                    className="relative overflow-hidden rounded-2xl bg-surface shadow-card"
                    initial={{ opacity: 0, y: LIST_RISE_PX }}
                    animate={{ opacity: 1, y: 0 }}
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
                    <Highlight flash={flash} id={goal.id} />
                    <div className="relative">
                      <PersonalGoalCard goal={goal} today={today} />
                    </div>
                  </m.li>
                ))}
              </ul>
            </LayoutGroup>
          )}
        </section>
      )}

      {done.length > 0 ? (
        <Collapsible
          label="Metas concluídas"
          open={showDone}
          onToggle={() => setShowDone((open) => !open)}
          showText={`Mostrar concluídas (${done.length})`}
          hideText="Ocultar concluídas"
          fade={fade}
        >
          {done.map((goal) => (
            <li
              key={goal.id}
              className="relative flex items-center gap-3 px-4 py-2"
            >
              <Highlight flash={flash} id={goal.id} />
              <PersonalGoalIcon area={goal.area} className="relative" />
              <span className="relative flex min-w-0 flex-1 flex-col">
                <Link
                  href={`/assistente/metas/${goal.id}`}
                  className="text-body text-pretty break-words text-fg after:absolute after:inset-0"
                >
                  {goal.name}
                </Link>
                {goal.completedOn ? (
                  <span className="text-caption text-fg-2">
                    {completedLabel(goal.completedOn, today)}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </Collapsible>
      ) : null}

      {archived.length > 0 ? (
        <Collapsible
          label="Metas arquivadas"
          open={showArchived}
          onToggle={() => setShowArchived((open) => !open)}
          showText={`Mostrar arquivadas (${archived.length})`}
          hideText="Ocultar arquivadas"
          fade={fade}
        >
          {archived.map((goal) => (
            <li
              key={goal.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
            >
              <PersonalGoalIcon area={goal.area} neutral />
              <Link
                href={`/assistente/metas/${goal.id}`}
                className="min-w-0 flex-[1_1_8rem] text-body text-pretty break-words text-fg-2"
              >
                {goal.name}
              </Link>
              <Button
                variant="secondary"
                size="sm"
                disabled={limitReached && goal.completedOn === null}
                onClick={async () => {
                  if (await restorePersonalGoal(goal.id, goal.name)) {
                    highlight(goal.id);
                  }
                }}
              >
                Reativar
              </Button>
            </li>
          ))}
        </Collapsible>
      ) : null}

      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target?.kind === "goal" ? (
          <PersonalGoalSheet
            key={sheet.key}
            today={today}
            goal={null}
            template={sheet.target.template}
            financialOptions={financialOptions}
            onDone={sheet.close}
            onSaved={highlight}
          />
        ) : sheet.target?.kind === "order" ? (
          <PersonalGoalsOrderSheet
            key={sheet.key}
            goals={active}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function Highlight({ flash, id }: { flash: Flash; id: string }) {
  if (flash?.id !== id) return null;
  return (
    <m.span
      key={flash.n}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-primary-soft"
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ duration: ROW_HIGHLIGHT_MS / 1000, ease: "easeOut" }}
    />
  );
}

function Collapsible({
  label,
  open,
  onToggle,
  showText,
  hideText,
  fade,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  showText: string;
  hideText: string;
  fade: { duration: number };
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className="flex flex-col gap-3">
      <Button
        variant="ghost"
        // on-primary-soft over the hover fill: --primary there is 4.46:1.
        className="max-w-full shrink self-start hover:text-on-primary-soft active:text-on-primary-soft"
        aria-expanded={open}
        onClick={onToggle}
      >
        {open ? hideText : showText}
      </Button>
      <AnimatePresence initial={false}>
        {open ? (
          <m.ul
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={fade}
            className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border"
          >
            {children}
          </m.ul>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

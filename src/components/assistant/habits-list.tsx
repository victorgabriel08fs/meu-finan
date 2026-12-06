"use client";

import { ArrowUpDown, Plus, Sprout } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { HABIT_LIMIT } from "@/lib/habits/messages";
import type { Habit, HabitSummary } from "@/server/domain/habits";
import { HabitIcon } from "./habit-icon";
import { HabitOrderSheet } from "./habit-order-sheet";
import type { HabitReminderAccess } from "./habit-reminder-field";
import { HabitRow } from "./habit-row";
import { HabitSheet, restoreHabit } from "./habit-sheet";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  REDUCED_FADE_MS,
  ROW_HIGHLIGHT_MS,
  staggerDelay,
} from "./motion";
import { HabitChecksProvider } from "./use-habit-checks";

type SheetTarget = { kind: "habit"; habit: Habit | null } | { kind: "order" };

/**
 * "Hábitos": the active habits with their week and the last 7 days, "Novo
 * hábito", "Mudar a ordem" and the archived ones (collapsed). Rows come in
 * staggered (fade + 8px); a habit just created or reactivated gets the
 * --primary-soft highlight that fades in 1.2s. Reduced motion: one quick
 * fade; the highlight (opacity) stays.
 */
export function HabitsList({
  today,
  active,
  archived,
  limitReached,
  reminders,
}: {
  today: string;
  active: HabitSummary[];
  archived: Habit[];
  limitReached: boolean;
  /** Null without notifications: the sheet has no reminder block. */
  reminders: HabitReminderAccess | null;
}) {
  const reduce = useReducedMotion() === true;
  const sheet = useSheetTarget<SheetTarget>();
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const highlight = (id: string) =>
    setFlash((current) => ({ id, n: (current?.n ?? 0) + 1 }));
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  const create = (
    <Button
      className="max-w-full shrink"
      onClick={() => sheet.show({ kind: "habit", habit: null })}
      disabled={limitReached}
    >
      <Plus aria-hidden="true" />
      {active.length === 0 ? "Criar hábito" : "Novo hábito"}
    </Button>
  );

  return (
    <HabitChecksProvider today={today}>
      {active.length === 0 ? (
        <EmptyState
          className="rounded-2xl bg-surface shadow-card"
          icon={<Sprout />}
          title="Que hábito você quer criar?"
          description="Beber água, ler, treinar: marque todo dia e veja a sequência crescer."
          action={create}
        />
      ) : (
        <section aria-label="Hábitos ativos" className="flex flex-col gap-3">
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
            <p className="text-caption text-fg-2">{HABIT_LIMIT}</p>
          ) : null}
          <ul className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border">
            {active.map((habit, index) => (
              <m.li
                key={habit.id}
                className="relative"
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
                      }
                }
              >
                {flash?.id === habit.id ? (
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
                  <HabitRow habit={habit} />
                </div>
              </m.li>
            ))}
          </ul>
        </section>
      )}

      {archived.length > 0 ? (
        <section
          aria-label="Hábitos arquivados"
          className="flex flex-col gap-3"
        >
          <Button
            variant="ghost"
            // on-primary-soft over the hover fill: --primary there is 4.46:1.
            className="self-start hover:text-on-primary-soft active:text-on-primary-soft"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((open) => !open)}
          >
            {showArchived
              ? "Ocultar arquivados"
              : `Mostrar arquivados (${archived.length})`}
          </Button>
          <AnimatePresence initial={false}>
            {showArchived ? (
              <m.ul
                key="archived"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={fade}
                className="overflow-hidden rounded-2xl bg-surface shadow-card [&>li+li]:border-t [&>li+li]:border-border"
              >
                {archived.map((habit) => (
                  <li
                    key={habit.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
                  >
                    <HabitIcon icon={habit.icon} color="neutral" />
                    <Link
                      href={`/assistente/habitos/${habit.id}`}
                      className="min-w-0 flex-[1_1_8rem] text-body text-pretty break-words text-fg-2"
                    >
                      {habit.name}
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={limitReached}
                      onClick={async () => {
                        if (await restoreHabit(habit.id, habit.name)) {
                          highlight(habit.id);
                        }
                      }}
                    >
                      Reativar
                    </Button>
                  </li>
                ))}
              </m.ul>
            ) : null}
          </AnimatePresence>
        </section>
      ) : null}

      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target?.kind === "habit" ? (
          <HabitSheet
            key={sheet.key}
            habit={sheet.target.habit}
            reminders={reminders}
            onDone={sheet.close}
            onSaved={highlight}
          />
        ) : sheet.target?.kind === "order" ? (
          <HabitOrderSheet
            key={sheet.key}
            habits={active}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </HabitChecksProvider>
  );
}

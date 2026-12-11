"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { ScrollToHash } from "@/components/app/scroll-to-hash";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { frequencyLabel, weekLabel } from "@/lib/habits/labels";
import type { HabitMood } from "@/lib/habits/mood-cross";
import { formatMoodAverage } from "@/lib/mood/levels";
import type { HabitSummary } from "@/server/domain/habits";
import { HabitCheckButton } from "./habit-check-button";
import { HabitIcon } from "./habit-icon";
import type { HabitReminderAccess } from "./habit-reminder-field";
import { HabitSheet } from "./habit-sheet";
import { HabitStreak } from "./habit-streak";
import { HabitsTodayHeader } from "./habits-all-done";
import { HabitChecksProvider, useHabitChecks } from "./use-habit-checks";

export type HabitMoodHighlight = {
  habitId: string;
  name: string;
  mood: HabitMood;
};

/**
 * "Hábitos de hoje" on the Assistente: today's habits with their button, the
 * streak (or the week, for "N vezes por semana"), and the habit whose days
 * go with a different mood, when there is one.
 */
export function HabitsTodayCard({
  today,
  habits,
  total,
  highlight,
  reminders,
}: {
  today: string;
  /** Today's habits, done ones included. */
  habits: HabitSummary[];
  /** Active habits, today's or not. */
  total: number;
  highlight: HabitMoodHighlight | null;
  reminders: HabitReminderAccess | null;
}) {
  return (
    <HabitChecksProvider today={today}>
      <TodayCard
        habits={habits}
        total={total}
        highlight={highlight}
        reminders={reminders}
      />
    </HabitChecksProvider>
  );
}

function TodayCard({
  habits,
  total,
  highlight,
  reminders,
}: {
  habits: HabitSummary[];
  total: number;
  highlight: HabitMoodHighlight | null;
  reminders: HabitReminderAccess | null;
}) {
  const titleId = useId();
  const checks = useHabitChecks();
  const sheet = useSheetTarget<true>();
  const rows = habits.map((habit) => ({ habit, stats: checks.statsOf(habit) }));
  const allDone = rows.length > 0 && rows.every((row) => row.stats.doneToday);
  return (
    <Card
      id="habitos-hoje"
      role="region"
      aria-labelledby={titleId}
      className="flex scroll-mt-16 flex-col gap-2"
    >
      <ScrollToHash id="habitos-hoje" />
      <div className="flex items-start gap-3">
        <HabitsTodayHeader
          titleId={titleId}
          allDone={allDone}
          subtitle={
            total === 0
              ? "Crie um hábito para acompanhar aqui."
              : rows.length === 0
                ? "Nenhum hábito para hoje."
                : "Marque o que você já fez."
          }
        />
        {total > 0 ? (
          <Link
            href="/assistente/habitos"
            className="-mr-1 inline-flex min-h-11 shrink-0 items-center rounded-control px-1 text-callout font-semibold text-primary"
          >
            Ver todos
          </Link>
        ) : null}
      </div>
      {total === 0 ? (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => sheet.show(true)}
        >
          <Plus aria-hidden="true" />
          Criar hábito
        </Button>
      ) : null}
      {rows.length > 0 ? (
        <ul className="-mx-1 flex flex-col">
          {rows.map(({ habit }) => (
            <TodayRow key={habit.id} habit={habit} />
          ))}
        </ul>
      ) : null}
      {highlight ? (
        <p className="text-caption text-pretty text-fg-2">
          {`Nos dias em que você fez “${highlight.name}”, seu humor médio foi ${formatMoodAverage(highlight.mood.with.average ?? 0)}. Nos outros, ${formatMoodAverage(highlight.mood.without.average ?? 0)}. `}
          <Link
            href={`/assistente/habitos/${highlight.habitId}`}
            className="inline-flex items-center font-semibold text-primary"
          >
            Ver
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </Link>
        </p>
      ) : null}
      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target ? (
          <HabitSheet
            key={sheet.key}
            habit={null}
            reminders={reminders}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </Card>
  );
}

function TodayRow({ habit }: { habit: HabitSummary }) {
  const streakId = useId();
  const checks = useHabitChecks();
  const stats = checks.statsOf(habit);
  return (
    <li className="flex min-h-13 items-center gap-3 px-1">
      <HabitIcon icon={habit.icon} color={habit.color} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold text-pretty break-words text-fg">
          {habit.name}
        </span>
        <span id={streakId} className="text-caption text-fg-2">
          {habit.frequency.kind === "weekly" ? (
            weekLabel(stats.week.done, stats.week.target)
          ) : stats.streak.count > 0 ? (
            <HabitStreak
              streak={stats.streak}
              color={habit.color}
              className="text-caption"
            />
          ) : (
            frequencyLabel(habit.frequency)
          )}
        </span>
      </span>
      <HabitCheckButton
        checked={stats.doneToday}
        color={habit.color}
        label={habit.name}
        describedBy={streakId}
        busy={checks.isBusy(habit.id, checks.today)}
        onCheckedChange={(done) => checks.setDone(habit, checks.today, done)}
      />
    </li>
  );
}

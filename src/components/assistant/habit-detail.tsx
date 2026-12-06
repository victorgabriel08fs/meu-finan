"use client";

import { Award, Bell, CalendarCheck, Flame, Pencil } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useId } from "react";
import { PageHeader } from "@/components/app/page-header";
import { StatTile } from "@/components/app/stat-tile";
import { useSheetTarget } from "@/components/planning/form/use-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import {
  frequencyLabel,
  streakLabel,
  WEEK_ORDER,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from "@/lib/habits/labels";
import { HABIT_CALENDAR_WEEKS, isScheduled } from "@/lib/habits/rules";
import { habitCalendar } from "@/lib/habits/stats";
import {
  habitReminderRange,
  isHabitReminderHour,
} from "@/lib/notifications/habit-times";
import type { HabitSummary } from "@/server/domain/habits";
import { CheckMark, HabitCheckButton } from "./habit-check-button";
import { habitDayLabel } from "./habit-day-strip";
import { HabitIcon } from "./habit-icon";
import type { HabitReminderAccess } from "./habit-reminder-field";
import { HabitSheet, restoreHabit } from "./habit-sheet";
import { HabitStreak } from "./habit-streak";
import { moodDayLabel } from "./mood-levels-ui";
import {
  CALENDAR_STAGGER_MS,
  EASE_ENTER,
  LIST_ENTER_MS,
  REDUCED_FADE_MS,
} from "./motion";
import { HabitChecksProvider, useHabitChecks } from "./use-habit-checks";

const ratioFormat = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 0,
});

/**
 * The detail of a habit: today's button, the streaks and the last 4 weeks'
 * rate, the last 5 weeks (the days of the window can be marked there too)
 * and, below, its mood card. An archived habit can only be reactivated.
 */
export function HabitDetailView({
  today,
  habit,
  reminders,
  children,
}: {
  today: string;
  habit: HabitSummary;
  /** Null without notifications: no reminder line, nor block in the sheet. */
  reminders: HabitReminderAccess | null;
  /** The mood card (server-rendered). */
  children?: ReactNode;
}) {
  return (
    <HabitChecksProvider today={today}>
      <Detail habit={habit} reminders={reminders}>
        {children}
      </Detail>
    </HabitChecksProvider>
  );
}

function Detail({
  habit,
  reminders,
  children,
}: {
  habit: HabitSummary;
  reminders: HabitReminderAccess | null;
  children?: ReactNode;
}) {
  const streakId = useId();
  const calendarId = useId();
  const checks = useHabitChecks();
  const sheet = useSheetTarget<true>();
  const stats = checks.statsOf(habit);
  const today = checks.today;
  const plannedToday = isScheduled(habit.frequency, today);
  const rate = stats.recentRate;
  return (
    <>
      <PageHeader
        title={habit.name}
        back={{ href: "/assistente/habitos", label: "Hábitos" }}
        actions={
          <Button variant="ghost" size="sm" onClick={() => sheet.show(true)}>
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <HabitIcon icon={habit.icon} color={habit.color} size="lg" />
        <div className="flex min-w-0 flex-[1_1_10rem] flex-col gap-1">
          <span className="text-body text-fg">
            {frequencyLabel(habit.frequency)}
          </span>
          {reminders && isHabitReminderHour(habit.reminderHour) ? (
            <span className="flex flex-wrap items-center gap-x-1.5 text-caption text-fg-2">
              <Bell aria-hidden="true" className="size-4 shrink-0 text-fg-3" />
              Lembrete: {habitReminderRange(habit.reminderHour)}
              {reminders.hasDevice ? null : (
                <>
                  <span aria-hidden="true">·</span>
                  <Link
                    href="/ajustes/notificacoes"
                    className="inline-flex min-h-11 items-center font-semibold text-primary"
                  >
                    ative as notificações para receber
                  </Link>
                </>
              )}
            </span>
          ) : null}
          {habit.archived ? (
            <Badge className="self-start">Arquivado</Badge>
          ) : (
            <HabitStreak
              id={streakId}
              streak={stats.streak}
              color={habit.color}
            />
          )}
        </div>
        {habit.archived ? (
          <Button
            variant="tonal"
            onClick={() => void restoreHabit(habit.id, habit.name)}
          >
            Reativar
          </Button>
        ) : plannedToday ? (
          <span className="flex items-center gap-2">
            <span className="text-callout text-fg-2" aria-hidden="true">
              Hoje
            </span>
            <HabitCheckButton
              size="lg"
              checked={stats.doneToday}
              color={habit.color}
              label={`${habit.name}, hoje`}
              describedBy={streakId}
              busy={checks.isBusy(habit.id, today)}
              onCheckedChange={(done) => checks.setDone(habit, today, done)}
            />
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile
          icon={<Flame />}
          label="Sequência atual"
          value={stats.streak.count > 0 ? streakLabel(stats.streak) : "—"}
        />
        <StatTile
          icon={<Award />}
          label="Melhor sequência"
          value={stats.best.count > 0 ? streakLabel(stats.best) : "—"}
        />
        <StatTile
          className="col-span-2 lg:col-span-1"
          icon={<CalendarCheck />}
          label="Últimas 4 semanas"
          value={rate.ratio === null ? "—" : ratioFormat.format(rate.ratio)}
          support={
            rate.ratio === null
              ? "Depois da primeira semana completa"
              : `${rate.done} de ${rate.target} marcações`
          }
        />
      </div>
      <section aria-labelledby={calendarId} className="flex flex-col gap-3">
        <h2 id={calendarId} className="text-headline text-fg">
          Últimas 5 semanas
        </h2>
        <HabitCalendar habit={habit} labelledBy={calendarId} />
      </section>
      {children}
      <Sheet open={sheet.isOpen} onOpenChange={sheet.onOpenChange}>
        {sheet.target ? (
          <HabitSheet
            key={sheet.key}
            habit={habit}
            reminders={reminders}
            onDone={sheet.close}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function HabitCalendar({
  habit,
  labelledBy,
}: {
  habit: HabitSummary;
  labelledBy: string;
}) {
  const reduce = useReducedMotion() === true;
  const checks = useHabitChecks();
  const today = checks.today;
  const weeks = habitCalendar({
    frequency: habit.frequency,
    startsOn: habit.startsOn,
    checks: checks.checksOf(habit),
    today,
    weeks: HABIT_CALENDAR_WEEKS,
  });
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <table
      aria-labelledby={labelledBy}
      className="w-full table-fixed border-separate border-spacing-y-1 rounded-2xl bg-surface px-2 py-3 shadow-card"
    >
      <thead>
        <tr>
          {WEEK_ORDER.map((day) => (
            <th
              key={day}
              scope="col"
              abbr={WEEKDAY_NAMES[day]}
              className="pb-1 text-micro font-normal text-fg-3"
            >
              {WEEKDAY_SHORT[day]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, row) => (
          <m.tr
            key={week[0]?.day}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={
              reduce
                ? fade
                : {
                    duration: LIST_ENTER_MS / 1000,
                    ease: EASE_ENTER,
                    delay: (row * CALENDAR_STAGGER_MS) / 1000,
                  }
            }
          >
            {week.map((cell) => {
              const spoken = moodDayLabel(cell.day, today, "");
              const state = cell.done
                ? "feito"
                : cell.scheduled
                  ? "não feito"
                  : "sem programação";
              const editable = cell.editable && !habit.archived;
              return (
                <td key={cell.day} className="p-0 text-center">
                  {editable ? (
                    // biome-ignore lint/a11y/useSemanticElements: a styled checkbox that animates
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={cell.done}
                      aria-label={habitDayLabel(habit.name, cell.day, today)}
                      aria-busy={checks.isBusy(habit.id, cell.day) || undefined}
                      onClick={() =>
                        checks.setDone(habit, cell.day, !cell.done)
                      }
                      className="mx-auto flex size-11 items-center justify-center rounded-full transition-[scale,background-color] duration-100 ease-standard active:scale-92 motion-reduce:active:scale-100 motion-reduce:active:bg-surface-3"
                    >
                      <CheckMark checked={cell.done} color={habit.color} />
                    </button>
                  ) : (
                    <span className="mx-auto flex size-11 items-center justify-center">
                      {cell.done || cell.scheduled ? (
                        <CheckMark checked={cell.done} color={habit.color} />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="size-8 rounded-full bg-surface-2"
                        />
                      )}
                      <span className="sr-only">{`${spoken}: ${cell.future ? "ainda não chegou" : state}`}</span>
                    </span>
                  )}
                </td>
              );
            })}
          </m.tr>
        ))}
      </tbody>
    </table>
  );
}

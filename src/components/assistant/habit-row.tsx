"use client";

import Link from "next/link";
import { useId } from "react";
import { frequencyLabel } from "@/lib/habits/labels";
import { isScheduled } from "@/lib/habits/rules";
import { HabitCheckButton } from "./habit-check-button";
import { HabitDayStrip } from "./habit-day-strip";
import { HabitIcon } from "./habit-icon";
import { HabitStreak } from "./habit-streak";
import { HabitWeekRing } from "./habit-week-ring";
import { type CheckableHabit, useHabitChecks } from "./use-habit-checks";

export type HabitRowHabit = CheckableHabit & { icon: string; color: string };

/**
 * A habit in the list. Line 1: icon, name (to the detail) with frequency and
 * streak, this week's ring and today's button, always on the right (the line
 * never wraps: the name column gives way). Line 2: the 6 days before today,
 * the rest of the window that can be marked (today is the button above).
 */
export function HabitRow({ habit }: { habit: HabitRowHabit }) {
  const streakId = useId();
  const checks = useHabitChecks();
  const stats = checks.statsOf(habit);
  const today = checks.today;
  const plannedToday = isScheduled(habit.frequency, today);
  return (
    <div className="@container flex flex-col gap-1 px-4 py-3">
      {/* One line: icon, text, ring, button. Narrow (large text): the text
          takes a line of its own below, the button stays on the right. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 [grid-template-areas:'icon_info_ring_button'] @max-[17rem]:[grid-template-areas:'icon_._ring_button'_'info_info_info_info']">
        <HabitIcon
          icon={habit.icon}
          color={habit.color}
          className="[grid-area:icon]"
        />
        <div className="flex min-w-0 flex-col [grid-area:info]">
          <Link
            href={`/assistente/habitos/${habit.id}`}
            className="self-start rounded-control text-body font-semibold text-pretty break-words text-fg underline-offset-2 hover:underline"
          >
            {habit.name}
          </Link>
          <span className="text-caption text-pretty text-fg-2">
            {frequencyLabel(habit.frequency)}
          </span>
          <HabitStreak
            id={streakId}
            streak={stats.streak}
            color={habit.color}
            className="text-caption"
          />
        </div>
        <div className="[grid-area:ring]">
          <HabitWeekRing
            done={stats.week.done}
            target={stats.week.target}
            name={habit.name}
          />
        </div>
        {plannedToday ? (
          <HabitCheckButton
            className="[grid-area:button]"
            checked={stats.doneToday}
            color={habit.color}
            label={`${habit.name}, hoje`}
            describedBy={streakId}
            busy={checks.isBusy(habit.id, today)}
            onCheckedChange={(done) => checks.setDone(habit, today, done)}
          />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center [grid-area:button]">
            <span
              aria-hidden="true"
              className="h-0.5 w-3 rounded-full bg-fg-3/60"
            />
            <span className="sr-only">Hoje: sem programação</span>
          </span>
        )}
      </div>
      <HabitDayStrip
        habit={habit}
        color={habit.color}
        days={stats.strip.slice(0, -1)}
        className="-mx-1 sm:ml-12 sm:max-w-[17rem]"
      />
    </div>
  );
}

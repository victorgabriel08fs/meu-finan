"use client";

import { dayOfWeek, parse } from "@/lib/finance/dates";
import { WEEKDAY_SHORT } from "@/lib/habits/labels";
import type { HabitStripDay } from "@/lib/habits/stats";
import { cn } from "@/lib/utils";
import { CheckMark } from "./habit-check-button";
import { moodDayLabel } from "./mood-levels-ui";
import { type CheckableHabit, useHabitChecks } from "./use-habit-checks";

/** "Treinar, hoje" · "Treinar, ter, 1/dez". */
export function habitDayLabel(name: string, day: string, today: string) {
  return day === today
    ? `${name}, hoje`
    : `${name}, ${moodDayLabel(day, today, "")}`;
}

/**
 * The last 7 days, today last: the weekday's letter over a 32px mark in a
 * 44px target. A day the habit is not planned for is a dash and cannot be
 * tapped. The strip is the whole window that can be marked.
 */
export function HabitDayStrip({
  habit,
  color,
  days,
  className,
}: {
  habit: CheckableHabit;
  color: string;
  days: readonly HabitStripDay[];
  className?: string;
}) {
  const checks = useHabitChecks();
  return (
    <ul
      aria-label={`${habit.name}: dias anteriores`}
      className={cn(
        "grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]",
        className,
      )}
    >
      {days.map((item) => {
        const letter = WEEKDAY_SHORT[dayOfWeek(parse(item.day))];
        const isToday = item.day === checks.today;
        return (
          <li key={item.day} className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className={cn(
                "text-micro",
                isToday ? "font-bold text-fg" : "text-fg-3",
              )}
            >
              {letter}
            </span>
            {item.editable ? (
              // biome-ignore lint/a11y/useSemanticElements: a styled checkbox that animates
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={habitDayLabel(habit.name, item.day, checks.today)}
                aria-busy={checks.isBusy(habit.id, item.day) || undefined}
                onClick={() => checks.setDone(habit, item.day, !item.done)}
                className="flex size-11 items-center justify-center rounded-full transition-[scale,background-color] duration-100 ease-standard active:scale-92 motion-reduce:active:scale-100 motion-reduce:active:bg-surface-3"
              >
                <CheckMark checked={item.done} color={color} size="md" />
              </button>
            ) : (
              <span className="flex size-11 items-center justify-center">
                <span
                  aria-hidden="true"
                  className="h-0.5 w-3 rounded-full bg-fg-3/60"
                />
                <span className="sr-only">
                  {`${moodDayLabel(item.day, checks.today, "")}: sem programação`}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

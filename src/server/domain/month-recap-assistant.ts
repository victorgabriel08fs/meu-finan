// The Assistente's parts of the monthly recap (flag `assistente_pessoal`,
// read through `assistantRecapFor`): the closed month's mood, sleep, small
// expenses, habits and goals, each with the month before when there is one.
// Read only, every query scoped by ctx.userId. The flag and the consent are
// checked by the caller, not here. Sensitive: never log any of it.

import type { SleepPattern } from "@/lib/finance";
import { addDays, iso, parse } from "@/lib/finance";
import { localDayStart } from "@/lib/format/datetime";
import { MOOD_INSIGHT_DAYS } from "@/lib/mood/levels";
import type { PersonalGoalArea } from "@/lib/personal-goals/rules";
import { type WeekMood, weekMood } from "@/lib/weekly-review/mood";
import { type WeekSleep, weekSleep } from "@/lib/weekly-review/sleep";
import { dayRange } from "@/lib/weekly-review/week";
import type { PeriodRange, UserContext } from "./context";
import { habitsPeriodProgress } from "./habits";
import { type ImpulseMonth, impulseMonth } from "./impulse";
import { previousClosingRange } from "./month-closing";
import { listMoodEntries } from "./mood";
import { type MoodPatternItem, moodPatternsBetween } from "./mood-patterns";
import { goalsDoneBetween } from "./personal-goals";
import { listSleepEntries } from "./sleep";
import { sleepPatternsBetween } from "./sleep-patterns";

export type MonthAssistantRecap = {
  start: string;
  end: string;
  month: string;
  previousMonth: string;
  mood: {
    month: WeekMood;
    previous: WeekMood;
    pattern: MoodPatternItem | null;
  };
  sleep: {
    month: WeekSleep;
    previous: WeekSleep;
    pattern: SleepPattern | null;
  };
  small: ImpulseMonth;
  habits: {
    done: number;
    target: number;
    items: {
      id: string;
      name: string;
      icon: string;
      color: string;
      done: number;
      target: number;
    }[];
  };
  goals: {
    stepsDone: number;
    completed: {
      id: string;
      name: string;
      area: PersonalGoalArea;
      completedOn: string;
    }[];
  };
};

/**
 * What the person recorded in the closed month `range` and the one before.
 * The patterns look at the MOOD_INSIGHT_DAYS up to the month's last day (a
 * month alone rarely has enough days for them).
 */
export async function monthAssistantRecap(
  ctx: UserContext,
  range: PeriodRange,
): Promise<MonthAssistantRecap> {
  const previous = previousClosingRange(ctx, range);
  const windowFrom = iso(addDays(parse(range.end), -(MOOD_INSIGHT_DAYS - 1)));
  const nextDay = iso(addDays(parse(range.end), 1));
  const [moods, nights, moodWindow, sleepWindow, small, habits, goals] =
    await Promise.all([
      listMoodEntries(ctx, { from: previous.start, to: range.end }),
      listSleepEntries(ctx, { from: previous.start, to: range.end }),
      moodPatternsBetween(ctx, windowFrom, range.end),
      sleepPatternsBetween(ctx, windowFrom, range.end),
      impulseMonth(ctx, range, previous),
      habitsPeriodProgress(ctx, range),
      goalsDoneBetween(ctx, {
        from: localDayStart(range.start, ctx.timeZone),
        to: localDayStart(nextDay, ctx.timeZone),
        start: range.start,
        end: range.end,
      }),
    ]);
  const current = dayRange(range.start, range.end);
  const before = dayRange(previous.start, previous.end);
  return {
    start: range.start,
    end: range.end,
    month: range.month,
    previousMonth: previous.month,
    mood: {
      month: weekMood(moods, current, ctx.todayIso),
      previous: weekMood(moods, before, ctx.todayIso),
      pattern: moodWindow.patterns[0] ?? null,
    },
    sleep: {
      month: weekSleep(nights, current, ctx.todayIso),
      previous: weekSleep(nights, before, ctx.todayIso),
      pattern: sleepWindow.patterns[0] ?? null,
    },
    small,
    habits: {
      done: habits.reduce((total, habit) => total + habit.done, 0),
      target: habits.reduce((total, habit) => total + habit.target, 0),
      items: habits,
    },
    goals: {
      stepsDone: goals.steps.length,
      completed: goals.completed,
    },
  };
}

import type { HabitWeek } from "@/lib/habits/stats";
import type { WeekRange } from "./week";

export type WeekHabitItem = {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** "N vezes por semana": no day is planned, any day counts. */
  weekly: boolean;
  week: HabitWeek;
};

export type WeekHabits<T extends WeekHabitItem = WeekHabitItem> = {
  /** Habits with a target this week, in the order received. */
  habits: (T & { met: boolean; ratio: number })[];
  /** Σ min(done, target). */
  done: number;
  target: number;
  ratio: number | null;
  /** Each day: habits done and habits planned (Monday first). */
  perDay: { done: number; scheduled: number }[];
};

/** The habits of a week, added up. */
export function weekHabits<T extends WeekHabitItem>(
  items: readonly T[],
  range: WeekRange,
): WeekHabits<T> {
  const habits = items
    .filter((item) => item.week.target > 0)
    .map((item) => ({
      ...item,
      met: item.week.done >= item.week.target,
      ratio: Math.min(item.week.done / item.week.target, 1),
    }));
  const done = habits.reduce(
    (sum, item) => sum + Math.min(item.week.done, item.week.target),
    0,
  );
  const target = habits.reduce((sum, item) => sum + item.week.target, 0);
  const perDay = range.days.map((day) => {
    let doneCount = 0;
    let scheduled = 0;
    for (const item of habits) {
      const entry = item.week.days.find((d) => d.day === day);
      if (!entry) continue;
      // "N vezes por semana" plans no day: a mark is what puts it there.
      if (!(item.weekly ? entry.done : entry.scheduled)) continue;
      scheduled += 1;
      if (entry.done) doneCount += 1;
    }
    return { done: doneCount, scheduled };
  });
  return {
    habits,
    done,
    target,
    ratio: target > 0 ? done / target : null,
    perDay,
  };
}

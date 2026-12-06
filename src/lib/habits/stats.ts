/**
 * What a habit's marks add up to: the streak, the best streak, this week's
 * progress, the rate of the last complete weeks and the 7-day strip. Pure.
 *
 * Rules:
 * - Nothing before `effectiveStart` counts: the creation day, or an older
 *   mark (marking a day before the creation moves the start back).
 * - "Todo dia" and "Dias da semana": the streak is planned days done in a row,
 *   walking back from today; marks on days that are not planned are ignored.
 *   Today planned and not done yet does not break it (today is skipped).
 * - "N vezes por semana": the streak counts weeks (Monday to Sunday) with
 *   done ≥ target, where each week's target is min(N, days of that week from
 *   the start on), so the first week is proportional. The current week not
 *   met yet does not break it.
 * - The best streak is the longest run in the whole history, without the
 *   allowance for today (or the current week).
 * - `recentRate`: Σ min(done, target) / Σ target over the 4 complete weeks
 *   before the current one; weeks entirely before the start are left out, and
 *   the ratio is null while there is no target at all.
 */
import { addDays, daysBetween, iso, parse } from "@/lib/finance/dates";
import {
  HABIT_PAST_DAYS,
  HABIT_RATE_WEEKS,
  type HabitFrequency,
  isScheduled,
  weekStartOf,
} from "./rules";

export type StreakUnit = "day" | "week";
export type Streak = { count: number; unit: StreakUnit };

export type HabitStripDay = {
  day: string;
  /** Planned by the frequency (always, for "N vezes por semana"). */
  scheduled: boolean;
  done: boolean;
  /** Can be marked: planned, within the last 7 days and from the start on. */
  editable: boolean;
};

export type HabitStats = {
  effectiveStart: string;
  /** Belongs to today's list: planned today, or the week still open. */
  dueToday: boolean;
  doneToday: boolean;
  streak: Streak;
  best: Streak;
  /** The current week, Monday to Sunday. */
  week: { from: string; to: string; done: number; target: number };
  recentRate: { done: number; target: number; ratio: number | null };
  /** The last 7 days, today last. */
  strip: HabitStripDay[];
};

export type HabitStatsInput = {
  frequency: HabitFrequency;
  /** Local day of the creation, `YYYY-MM-DD`. */
  startsOn: string;
  /** Marked days, `YYYY-MM-DD`; order and repeats do not matter. */
  checks: readonly string[];
  today: string;
};

function shift(day: string, count: number): string {
  return iso(addDays(parse(day), count));
}

/** The earliest of the creation day and the marks up to today. */
export function effectiveStartOf(
  startsOn: string,
  checks: readonly string[],
  today: string,
): string {
  let start = startsOn;
  for (const day of checks) if (day <= today && day < start) start = day;
  return start;
}

/** Days of the week starting `monday` on or after `start` (0..7). */
function daysFrom(monday: string, start: string): number {
  if (start <= monday) return 7;
  const skipped = daysBetween(parse(monday), parse(start));
  return Math.max(0, 7 - skipped);
}

type Week = { from: string; done: number; target: number };

export type HabitWeekDay = {
  day: string;
  /** Planned by the frequency, from the start on (every day for "N vezes"). */
  scheduled: boolean;
  done: boolean;
};

export type HabitWeek = {
  from: string;
  to: string;
  done: number;
  target: number;
  days: HabitWeekDay[];
};

/** Each day of [from, to] in order. */
function eachDay(from: string, to: string, visit: (day: string) => void) {
  for (let day = from; day <= to; day = shift(day, 1)) visit(day);
}

/**
 * The week starting `monday` of a habit whose marks up to today are `done`
 * and whose start is `start`: done and target by the rules above, and each
 * day. Days after today count in the target, as the current week does.
 */
function weekOfHabit(
  frequency: HabitFrequency,
  start: string,
  done: ReadonlySet<string>,
  monday: string,
): HabitWeek {
  const sunday = shift(monday, 6);
  const planned = (day: string) => day >= start && isScheduled(frequency, day);
  const days: HabitWeekDay[] = [];
  let count = 0;
  let target = 0;
  eachDay(monday, sunday, (day) => {
    const scheduled = planned(day);
    const isDone = done.has(day);
    days.push({ day, scheduled, done: isDone });
    if (frequency.kind === "weekly") {
      if (isDone) count += 1;
      return;
    }
    if (!scheduled) return;
    target += 1;
    if (isDone) count += 1;
  });
  if (frequency.kind === "weekly") {
    target = Math.min(frequency.times, daysFrom(monday, start));
  }
  return { from: monday, to: sunday, done: count, target, days };
}

/** Any week of a habit (Monday `monday`), by the same rules as `habitStats`. */
export function habitWeek(input: HabitStatsInput & { monday: string }) {
  const start = effectiveStartOf(input.startsOn, input.checks, input.today);
  const done = new Set(
    input.checks.filter((d) => d >= start && d <= input.today),
  );
  return weekOfHabit(input.frequency, start, done, input.monday);
}

export type HabitPeriod = { done: number; target: number };

/**
 * A habit over [from, to] (a month's period) by the rules of `habitStats`:
 * nothing before the effective start. "Todo dia" and "Dias da semana": target
 * = planned days of the interval, done = planned days marked. "N vezes por
 * semana": for each week (Monday to Sunday) touching the interval, target =
 * round(N × days of the week inside the interval / 7) and done = the marks
 * inside it, at most that target, so a week cut by the month's border is
 * proportional.
 */
export function habitPeriod(
  input: HabitStatsInput & { from: string; to: string },
): HabitPeriod {
  const { frequency, today, to } = input;
  const start = effectiveStartOf(input.startsOn, input.checks, today);
  const from = input.from > start ? input.from : start;
  if (from > to) return { done: 0, target: 0 };
  const marked = new Set(
    input.checks.filter((day) => day >= from && day <= to && day <= today),
  );
  if (frequency.kind !== "weekly") {
    let done = 0;
    let target = 0;
    eachDay(from, to, (day) => {
      if (!isScheduled(frequency, day)) return;
      target += 1;
      if (marked.has(day)) done += 1;
    });
    return { done, target };
  }
  const inScope = new Map<string, { days: number; marks: number }>();
  eachDay(from, to, (day) => {
    const monday = weekStartOf(day);
    const week = inScope.get(monday) ?? { days: 0, marks: 0 };
    week.days += 1;
    if (marked.has(day)) week.marks += 1;
    inScope.set(monday, week);
  });
  let done = 0;
  let target = 0;
  for (const week of inScope.values()) {
    const weekTarget = Math.round((frequency.times * week.days) / 7);
    target += weekTarget;
    done += Math.min(week.marks, weekTarget);
  }
  return { done, target };
}

export function habitStats(input: HabitStatsInput): HabitStats {
  const { frequency, startsOn, today } = input;
  const start = effectiveStartOf(startsOn, input.checks, today);
  const done = new Set(input.checks.filter((d) => d >= start && d <= today));
  const planned = (day: string) => day >= start && isScheduled(frequency, day);

  const weekOf = (monday: string): Week =>
    weekOfHabit(frequency, start, done, monday);

  const thisMonday = weekStartOf(today);
  const current = weekOf(thisMonday);
  const doneToday = done.has(today);

  let streak: Streak;
  let best: Streak;
  if (frequency.kind === "weekly") {
    const met = (week: Week) => week.target > 0 && week.done >= week.target;
    // Current week: counts when met, never breaks.
    let count = met(current) ? 1 : 0;
    const firstMonday = weekStartOf(start);
    for (
      let monday = shift(thisMonday, -7);
      monday >= firstMonday;
      monday = shift(monday, -7)
    ) {
      if (!met(weekOf(monday))) break;
      count += 1;
    }
    let run = 0;
    let longest = 0;
    for (
      let monday = firstMonday;
      monday <= thisMonday;
      monday = shift(monday, 7)
    ) {
      run = met(weekOf(monday)) ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    streak = { count, unit: "week" };
    best = { count: Math.max(longest, count), unit: "week" };
  } else {
    let count = 0;
    let day = planned(today) && !doneToday ? shift(today, -1) : today;
    for (; day >= start; day = shift(day, -1)) {
      if (!planned(day)) continue;
      if (!done.has(day)) break;
      count += 1;
    }
    let run = 0;
    let longest = 0;
    eachDay(start, today, (each) => {
      if (!planned(each)) return;
      run = done.has(each) ? run + 1 : 0;
      longest = Math.max(longest, run);
    });
    streak = { count, unit: "day" };
    best = { count: Math.max(longest, count), unit: "day" };
  }

  let rateDone = 0;
  let rateTarget = 0;
  for (let back = 1; back <= HABIT_RATE_WEEKS; back += 1) {
    const week = weekOf(shift(thisMonday, -7 * back));
    rateTarget += week.target;
    rateDone += Math.min(week.done, week.target);
  }

  const dueToday =
    frequency.kind === "daily"
      ? true
      : frequency.kind === "weekdays"
        ? isScheduled(frequency, today)
        : current.done < current.target || doneToday;

  const strip: HabitStripDay[] = [];
  for (let back = HABIT_PAST_DAYS; back >= 0; back -= 1) {
    const day = shift(today, -back);
    const scheduled = isScheduled(frequency, day);
    strip.push({
      day,
      scheduled,
      done: done.has(day),
      editable: scheduled && day >= startsOn,
    });
  }

  return {
    effectiveStart: start,
    dueToday,
    doneToday,
    streak,
    best,
    week: {
      from: thisMonday,
      to: shift(thisMonday, 6),
      done: current.done,
      target: current.target,
    },
    recentRate: {
      done: rateDone,
      target: rateTarget,
      ratio: rateTarget === 0 ? null : rateDone / rateTarget,
    },
    strip,
  };
}

export type HabitCalendarDay = {
  day: string;
  /** Planned by the frequency, from the start on, up to today. */
  scheduled: boolean;
  done: boolean;
  /** Within the window that can be marked (the last 7 days). */
  editable: boolean;
  /** After today. */
  future: boolean;
};

/**
 * The detail's calendar: `weeks` weeks Monday to Sunday ending with the
 * current one, oldest first (rows of 7).
 */
export function habitCalendar(
  input: HabitStatsInput & { weeks: number },
): HabitCalendarDay[][] {
  const { frequency, today } = input;
  const start = effectiveStartOf(input.startsOn, input.checks, today);
  const done = new Set(input.checks);
  const oldestEditable = shift(today, -HABIT_PAST_DAYS);
  const first = shift(weekStartOf(today), -7 * (input.weeks - 1));
  return Array.from({ length: input.weeks }, (_, row) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = shift(first, row * 7 + column);
      const future = day > today;
      const byFrequency = isScheduled(frequency, day);
      return {
        day,
        scheduled: !future && day >= start && byFrequency,
        done: !future && done.has(day),
        editable:
          !future &&
          day >= oldestEditable &&
          day >= input.startsOn &&
          byFrequency,
        future,
      };
    }),
  );
}

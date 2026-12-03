/**
 * "{Hábito} e o humor": the average mood on days the habit was done against
 * the planned days it was not, over a window. Shows what goes together in the
 * records, never what causes what. Pure.
 */
import { addDays, iso, parse } from "@/lib/finance/dates";
import {
  HABIT_MOOD_MIN_DAYS,
  HABIT_MOOD_SIMILAR,
  type HabitFrequency,
  isScheduled,
} from "./rules";

export type HabitMoodVerdict =
  | "higher_with"
  | "lower_with"
  | "similar"
  | "insufficient";

export type HabitMoodGroup = { days: number; average: number | null };

export type HabitMood = {
  with: HabitMoodGroup;
  without: HabitMoodGroup;
  verdict: HabitMoodVerdict;
  /** `with.average − without.average`; null when insufficient. */
  difference: number | null;
  /** Days with a mood still missing in each group (0 when enough). */
  missingWith: number;
  missingWithout: number;
};

export type HabitMoodInput = {
  frequency: HabitFrequency;
  effectiveStart: string;
  checks: readonly string[];
  moods: readonly { date: string; level: number }[];
  /** Inclusive window, `YYYY-MM-DD`. */
  from: string;
  to: string;
};

function group(levels: number[]): HabitMoodGroup {
  if (levels.length === 0) return { days: 0, average: null };
  const total = levels.reduce((sum, level) => sum + level, 0);
  return { days: levels.length, average: total / levels.length };
}

/**
 * "With" = marked days of the window with a mood (planned ones only, for
 * "Dias da semana"). "Without" = planned days from the start on, with a mood
 * and no mark ("N vezes por semana": every day). Averages are not rounded:
 * the label rounds.
 */
export function habitMood(input: HabitMoodInput): HabitMood {
  const { frequency, effectiveStart, from, to } = input;
  const done = new Set(input.checks);
  const withLevels: number[] = [];
  const withoutLevels: number[] = [];
  const seen = new Set<string>();
  for (const { date, level } of input.moods) {
    if (!Number.isInteger(level) || level < 1 || level > 5) {
      throw new RangeError(`level must be 1..5 (received ${level})`);
    }
    if (seen.has(date)) {
      throw new RangeError(`date must not repeat (received ${date})`);
    }
    seen.add(date);
    if (date < from || date > to || date < effectiveStart) continue;
    if (!isScheduled(frequency, date)) continue;
    (done.has(date) ? withLevels : withoutLevels).push(level);
  }
  const withGroup = group(withLevels);
  const withoutGroup = group(withoutLevels);
  const missingWith = Math.max(0, HABIT_MOOD_MIN_DAYS - withGroup.days);
  const missingWithout = Math.max(0, HABIT_MOOD_MIN_DAYS - withoutGroup.days);
  if (
    missingWith > 0 ||
    missingWithout > 0 ||
    withGroup.average === null ||
    withoutGroup.average === null
  ) {
    return {
      with: withGroup,
      without: withoutGroup,
      verdict: "insufficient",
      difference: null,
      missingWith,
      missingWithout,
    };
  }
  const difference = withGroup.average - withoutGroup.average;
  const verdict: HabitMoodVerdict =
    Math.abs(difference) < HABIT_MOOD_SIMILAR
      ? "similar"
      : difference > 0
        ? "higher_with"
        : "lower_with";
  return {
    with: withGroup,
    without: withoutGroup,
    verdict,
    difference,
    missingWith,
    missingWithout,
  };
}

/** The first day of a window of `days` days ending `today`. */
export function windowStart(today: string, days: number): string {
  return iso(addDays(parse(today), -(days - 1)));
}

/**
 * The habit whose mood differs the most (higher or lower), for the hub; null
 * when none has a conclusion.
 */
export function pickHabitMoodHighlight<T extends { mood: HabitMood }>(
  list: readonly T[],
): T | null {
  let best: T | null = null;
  for (const item of list) {
    const { verdict, difference } = item.mood;
    if (verdict !== "higher_with" && verdict !== "lower_with") continue;
    if (difference === null) continue;
    if (
      best === null ||
      Math.abs(difference) > Math.abs(best.mood.difference ?? 0)
    ) {
      best = item;
    }
  }
  return best;
}

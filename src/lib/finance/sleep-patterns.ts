import { assertInteger, show } from "./guards";
import {
  byScore,
  checkedCents,
  comparedMoney,
  comparedMood,
  MOOD_MIN_DIFF,
  type MoneyPatternData,
  type MoodPatternData,
  PATTERN_MIN_DAYS,
  SPENDING_MIN_DIFF_CENTS,
  SPENDING_MIN_RATIO,
} from "./mood-patterns";

/**
 * Patterns of sleep and energy with the mood and the spending (Assistente,
 * flag `assistente_pessoal`): the same cautious engine as the mood patterns
 * (minimum days per group, leave-one-out, never a cause). The date of a night
 * is the day it ended, so a night goes with the mood and the spending of the
 * day after it.
 */

/** A short night: less than 6h. */
export const SHORT_SLEEP_MINUTES = 360;
/** A good night: 7h or more (6h–6h59 stays out of both groups). */
export const ENOUGH_SLEEP_MINUTES = 420;
export const SLEEP_PATTERN_MAX = 4;

export type SleepDay = {
  date: string;
  minutes: number;
  quality: number;
  energy: number;
};

export type SleepPatternsInput = {
  /** Inclusive window, `YYYY-MM-DD`. */
  from: string;
  to: string;
  /** One per date. */
  sleep: readonly SleepDay[];
  /** Levels 1..5, one per date. */
  moods: readonly { date: string; level: number }[];
  /** Paid expenses per day, cents ≥ 0. */
  spentByDay: ReadonlyMap<string, number>;
};

export type SleepPattern =
  | ({
      id: "short_sleep:mood";
      kind: "short_sleep_mood";
      score: number;
      shortDays: number;
      enoughDays: number;
    } & MoodPatternData)
  | ({
      // low = short nights, high = 7h or more.
      id: "short_sleep:spending";
      kind: "short_sleep_spending";
      score: number;
    } & MoneyPatternData)
  | ({
      // with = quality 1–2, without = quality 4–5.
      id: "quality:mood";
      kind: "sleep_quality_mood";
      score: number;
      badNights: number;
      goodNights: number;
    } & MoodPatternData)
  | ({
      // low = energy 1–2, high = energy 4–5.
      id: "energy:spending";
      kind: "energy_spending";
      score: number;
    } & MoneyPatternData);

export type SleepPatternKind = SleepPattern["kind"];

function isShort(day: SleepDay): boolean {
  return day.minutes < SHORT_SLEEP_MINUTES;
}

function isEnough(day: SleepDay): boolean {
  return day.minutes >= ENOUGH_SLEEP_MINUTES;
}

/**
 * The patterns of the window, highest score first (ties by id), at most
 * SLEEP_PATTERN_MAX:
 * - short sleep × mood: mood after nights under 6h × after nights of 7h or
 *   more (only days with both records);
 * - short sleep × spending: paid expenses on those days (a day without
 *   spending counts as 0);
 * - quality × mood: mood after nights slept badly (1–2) × well (4–5);
 * - energy × spending: paid expenses on low-energy days (1–2) × high (4–5).
 */
export function sleepPatterns(input: SleepPatternsInput): SleepPattern[] {
  const { from, to } = input;
  const seen = new Set<string>();
  const nights: SleepDay[] = [];
  for (const day of input.sleep) {
    assertInteger(day.minutes, "minutes", 0, 1440);
    assertInteger(day.quality, "quality", 1, 5);
    assertInteger(day.energy, "energy", 1, 5);
    if (seen.has(day.date)) {
      throw new RangeError(`date must not repeat (received ${show(day.date)})`);
    }
    seen.add(day.date);
    if (day.date >= from && day.date <= to) nights.push(day);
  }
  const moodByDate = new Map<string, number>();
  for (const { date, level } of input.moods) {
    assertInteger(level, "level", 1, 5);
    if (moodByDate.has(date)) {
      throw new RangeError(`date must not repeat (received ${show(date)})`);
    }
    moodByDate.set(date, level);
  }
  checkedCents(input.spentByDay, "spentByDay");
  // Same result whatever the order of the input.
  nights.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const patterns: SleepPattern[] = [];
  const moodsOf = (days: readonly SleepDay[]) =>
    days.flatMap((day) => {
      const level = moodByDate.get(day.date);
      return level === undefined ? [] : [level];
    });
  const spentOf = (days: readonly SleepDay[]) =>
    days.map((day) => input.spentByDay.get(day.date) ?? 0);
  const spending = { ratio: SPENDING_MIN_RATIO, diff: SPENDING_MIN_DIFF_CENTS };

  const short = nights.filter(isShort);
  const enough = nights.filter(isEnough);

  const shortMoods = moodsOf(short);
  const enoughMoods = moodsOf(enough);
  if (
    shortMoods.length >= PATTERN_MIN_DAYS &&
    enoughMoods.length >= PATTERN_MIN_DAYS
  ) {
    const result = comparedMood(
      shortMoods,
      enoughMoods,
      MOOD_MIN_DIFF,
      PATTERN_MIN_DAYS,
    );
    if (result) {
      patterns.push({
        id: "short_sleep:mood",
        kind: "short_sleep_mood",
        shortDays: shortMoods.length,
        enoughDays: enoughMoods.length,
        ...result,
      });
    }
  }

  const shortSpending = comparedMoney(
    spentOf(short),
    spentOf(enough),
    spending,
  );
  if (shortSpending) {
    patterns.push({
      id: "short_sleep:spending",
      kind: "short_sleep_spending",
      ...shortSpending,
    });
  }

  const badMoods = moodsOf(nights.filter((day) => day.quality <= 2));
  const goodMoods = moodsOf(nights.filter((day) => day.quality >= 4));
  if (
    badMoods.length >= PATTERN_MIN_DAYS &&
    goodMoods.length >= PATTERN_MIN_DAYS
  ) {
    const result = comparedMood(
      badMoods,
      goodMoods,
      MOOD_MIN_DIFF,
      PATTERN_MIN_DAYS,
    );
    if (result) {
      patterns.push({
        id: "quality:mood",
        kind: "sleep_quality_mood",
        badNights: badMoods.length,
        goodNights: goodMoods.length,
        ...result,
      });
    }
  }

  const energySpending = comparedMoney(
    spentOf(nights.filter((day) => day.energy <= 2)),
    spentOf(nights.filter((day) => day.energy >= 4)),
    spending,
  );
  if (energySpending) {
    patterns.push({
      id: "energy:spending",
      kind: "energy_spending",
      ...energySpending,
    });
  }

  return byScore(patterns).slice(0, SLEEP_PATTERN_MAX);
}

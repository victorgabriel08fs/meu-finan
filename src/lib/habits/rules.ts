/**
 * Habits of the Assistente (flag `assistente_pessoal`): the limits, the
 * frequency of a habit and how it maps to the table's columns. Pure; dates
 * come from the finance engine, never the other way round.
 */
import {
  addDays,
  dayOfWeek,
  iso,
  type LocalDate,
  parse,
} from "@/lib/finance/dates";

export const HABIT_NAME_MAX = 40;
/** Active habits a person may have at once (archived ones do not count). */
export const HABITS_ACTIVE_MAX = 12;
/** Days before today that can still be marked: today + 6 = the 7-day strip. */
export const HABIT_PAST_DAYS = 6;
export const HABIT_STRIP_DAYS = 7;
/** "N vezes por semana" goes up to 6 (7 is "Todo dia"). */
export const HABIT_TIMES_MAX = 6;
/** Weeks start on Monday (dayOfWeek: 0 = Sunday). */
export const HABIT_WEEK_STARTS_ON = 1;
/** Complete weeks of "Últimas 4 semanas". */
export const HABIT_RATE_WEEKS = 4;
/** Weeks of the detail's calendar, the current one included. */
export const HABIT_CALENDAR_WEEKS = 5;
/** Window of the habit × mood comparison, today included. */
export const HABIT_MOOD_DAYS = 90;
/** Fewest days with a mood each group (with, without) needs. */
export const HABIT_MOOD_MIN_DAYS = 5;
/** Below this difference (points) the two averages count as similar. */
export const HABIT_MOOD_SIMILAR = 0.3;

/** The same list as HABIT_FREQUENCY_KINDS in src/server/db/schema/enums.ts. */
export const HABIT_FREQUENCY_KINDS = ["daily", "weekdays", "weekly"] as const;
export type HabitFrequencyKind = (typeof HABIT_FREQUENCY_KINDS)[number];

/** 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type HabitFrequency =
  | { kind: "daily" }
  | { kind: "weekdays"; days: Weekday[] }
  | { kind: "weekly"; times: number };

/** The category palette without `neutral` (doc 02 §3.2). */
export const HABIT_COLORS = [
  "cat-1",
  "cat-2",
  "cat-3",
  "cat-4",
  "cat-5",
  "cat-6",
  "cat-7",
  "cat-8",
] as const;
export type HabitColor = (typeof HABIT_COLORS)[number];

/** Lucide names (kebab-case) a habit may use; the UI maps them to icons. */
export const HABIT_ICON_NAMES = [
  "droplet",
  "dumbbell",
  "footprints",
  "bike",
  "book-open",
  "bed",
  "moon",
  "sun",
  "apple",
  "salad",
  "pill",
  "brain",
  "heart",
  "music",
  "pen-line",
  "languages",
  "leaf",
  "sprout",
  "cigarette-off",
  "phone-off",
  "bath",
  "wind",
  "hand-heart",
  "sparkles",
] as const;
export type HabitIconName = (typeof HABIT_ICON_NAMES)[number];

/** Monday to Friday, in week order. */
export const WORKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5];

function asDate(date: LocalDate | string): LocalDate {
  return typeof date === "string" ? parse(date) : date;
}

/** Bit d set for each day d (1..127 for a non-empty set). */
export function weekdaysToMask(days: readonly number[]): number {
  let mask = 0;
  for (const day of days) {
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new RangeError(`weekday must be 0..6 (received ${day})`);
    }
    mask |= 1 << day;
  }
  return mask;
}

export function maskToWeekdays(mask: number): Weekday[] {
  const days: Weekday[] = [];
  for (let day = 0; day <= 6; day += 1) {
    if (mask & (1 << day)) days.push(day as Weekday);
  }
  return days;
}

export type HabitScheduleRow = {
  frequency: HabitFrequencyKind;
  weekdays: number | null;
  timesPerWeek: number | null;
};

export function frequencyFromRow(row: HabitScheduleRow): HabitFrequency {
  if (row.frequency === "weekdays") {
    return { kind: "weekdays", days: maskToWeekdays(row.weekdays ?? 0) };
  }
  if (row.frequency === "weekly") {
    return { kind: "weekly", times: row.timesPerWeek ?? 1 };
  }
  return { kind: "daily" };
}

export function frequencyToRow(frequency: HabitFrequency): HabitScheduleRow {
  if (frequency.kind === "weekdays") {
    return {
      frequency: "weekdays",
      weekdays: weekdaysToMask(frequency.days),
      timesPerWeek: null,
    };
  }
  if (frequency.kind === "weekly") {
    return {
      frequency: "weekly",
      weekdays: null,
      timesPerWeek: frequency.times,
    };
  }
  return { frequency: "daily", weekdays: null, timesPerWeek: null };
}

/**
 * Whether the habit is planned for `date`. "N vezes por semana" may be done
 * on any day, so every day counts as planned for it.
 */
export function isScheduled(
  frequency: HabitFrequency,
  date: LocalDate | string,
): boolean {
  if (frequency.kind !== "weekdays") return true;
  return frequency.days.includes(dayOfWeek(asDate(date)) as Weekday);
}

/** The Monday of the week of `date`, as `YYYY-MM-DD`. */
export function weekStartOf(date: LocalDate | string): string {
  const day = asDate(date);
  const back = (dayOfWeek(day) - HABIT_WEEK_STARTS_ON + 7) % 7;
  return iso(addDays(day, -back));
}

/** Trims and collapses spaces. */
export function normalizeHabitName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

export function isHabitIconName(name: string): name is HabitIconName {
  return (HABIT_ICON_NAMES as readonly string[]).includes(name);
}

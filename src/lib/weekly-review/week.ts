/**
 * The weekly review of the Assistente (flag `assistente_pessoal`): the week
 * (Monday to Sunday, as the habits), which weeks can be shown, which focus
 * can be edited and what the Resumo's card asks for. Pure; "today" is always
 * an argument (the person's local day).
 */
import { addDays, dayOfWeek, iso, parse } from "@/lib/finance/dates";
import { weekStartOf } from "@/lib/habits/rules";

/** Weeks before the current one the review goes back. */
export const WEEK_REVIEW_WEEKS_BACK = 52;
/** Longest focus (characters), as the `weekly_focus_focus_check` constraint. */
export const WEEKLY_FOCUS_MAX = 140;
/** Days with a mood each week needs before their averages are compared. */
export const WEEK_MOOD_MIN_DAYS = 3;
/** Smallest change in spending (10%) worth a highlight. */
export const WEEK_CHANGE_MIN = 0.1;
/** Smallest change in the average mood (points) worth a highlight. */
export const WEEK_MOOD_CHANGE_MIN = 0.3;
/**
 * Smallest change in the average sleep per night (minutes) worth a highlight;
 * both weeks need WEEK_MOOD_MIN_DAYS nights.
 */
export const WEEK_SLEEP_CHANGE_MIN = 30;

/**
 * Nights with a small expense late at night (Quando você gasta) a week needs,
 * and the smallest change from the week before, worth a highlight.
 */
export const WEEK_LATE_NIGHTS_MIN = 2;
export const WEEK_LATE_NIGHTS_CHANGE = 2;

export type WeekRange = { start: string; end: string; days: string[] };

function shiftDay(day: string, count: number): string {
  return iso(addDays(parse(day), count));
}

/** The 7 days of the week starting on `start` (a Monday). */
export function weekRange(start: string): WeekRange {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  return { start, end: days[6] as string, days };
}

/** Every day from `start` to `end`, both included (a month's period). */
export function dayRange(start: string, end: string): WeekRange {
  const days: string[] = [];
  for (let day = start; day <= end; day = shiftDay(day, 1)) days.push(day);
  return { start, end, days };
}

export function currentWeekStart(todayIso: string): string {
  return weekStartOf(todayIso);
}

/** The Monday `count` weeks after (before, when negative) `start`. */
export function shiftWeek(start: string, count: number): string {
  return shiftDay(start, 7 * count);
}

export function oldestWeekStart(todayIso: string): string {
  return shiftWeek(currentWeekStart(todayIso), -WEEK_REVIEW_WEEKS_BACK);
}

function validDay(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return iso(parse(value));
  } catch {
    return null;
  }
}

/** A real date that is a Monday. */
export function isWeekStart(day: string): boolean {
  const valid = validDay(day);
  return valid !== null && dayOfWeek(parse(valid)) === 1;
}

/**
 * The week of `?semana=`: missing or invalid → the current week; any date →
 * the Monday of its week, kept between the oldest week and the current one.
 * Never a 404 (as `?mes=`).
 */
export function resolveWeek(
  param: string | string[] | undefined,
  todayIso: string,
): string {
  const current = currentWeekStart(todayIso);
  const day = validDay(Array.isArray(param) ? param[0] : param);
  if (day === null) return current;
  const start = weekStartOf(day);
  if (start > current) return current;
  const oldest = oldestWeekStart(todayIso);
  return start < oldest ? oldest : start;
}

export type WeekPhase = "current" | "past";

export function weekPhase(start: string, todayIso: string): WeekPhase {
  return start >= currentWeekStart(todayIso) ? "current" : "past";
}

/** Days of the week lived so far, today included (7 for a past week). */
export function elapsedDays(range: WeekRange, todayIso: string): number {
  return range.days.filter((day) => day <= todayIso).length;
}

/** The focus of the current week and of the next one can be chosen. */
export function isFocusEditable(weekStart: string, todayIso: string): boolean {
  const current = currentWeekStart(todayIso);
  return weekStart === current || weekStart === shiftWeek(current, 1);
}

/** Trims and collapses spaces; an empty focus is no focus. */
export function normalizeWeeklyFocus(
  text: string | null | undefined,
): string | null {
  const normalized = (text ?? "").replace(/\s+/g, " ").trim();
  return normalized === "" ? null : normalized;
}

export type WeeklyCardState =
  | "review_weekend"
  | "next_set"
  | "review_last_week"
  | "choose_focus"
  | "focus";

/**
 * What the Resumo's "Sua semana" asks for: on Saturday and Sunday, to review
 * the week (until the next week's focus is chosen); on Monday without a
 * focus, to look back at last week; Tuesday to Friday without one, to choose.
 */
export function weeklyCardState({
  todayIso,
  hasCurrentFocus,
  hasNextFocus,
}: {
  todayIso: string;
  hasCurrentFocus: boolean;
  hasNextFocus: boolean;
}): WeeklyCardState {
  const weekday = dayOfWeek(parse(todayIso));
  if (weekday === 6 || weekday === 0) {
    return hasNextFocus ? "next_set" : "review_weekend";
  }
  if (hasCurrentFocus) return "focus";
  return weekday === 1 ? "review_last_week" : "choose_focus";
}

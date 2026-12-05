// Weekly review of the Assistente (flag `assistente_pessoal`): how the week
// went (spending against its share of the budgets, mood, sleep, nights with
// small expenses late at night, habits, goals, the
// days of the Diário, never its text) and the focus the person picks for a
// week, keyed by (ctx.userId, week_start). The only value from the client is
// the week. Sensitive: never log the focus.
import { and, eq, inArray } from "drizzle-orm";
import {
  iso,
  isoMonth,
  parse,
  periodContaining,
  type WeekBudget,
  weekBudget,
} from "@/lib/finance";
import { localDayStart } from "@/lib/format/datetime";
import { type WeekHabits, weekHabits } from "@/lib/weekly-review/habits";
import {
  type WeekHighlight,
  weekHighlights,
} from "@/lib/weekly-review/highlights";
import {
  WEEKLY_FOCUS_CLOSED,
  WEEKLY_FOCUS_LONG,
  WEEKLY_FOCUS_WEEK_INVALID,
} from "@/lib/weekly-review/messages";
import { type WeekMood, weekMood } from "@/lib/weekly-review/mood";
import { type WeekSleep, weekSleep } from "@/lib/weekly-review/sleep";
import { focusSuggestions } from "@/lib/weekly-review/suggestions";
import {
  currentWeekStart,
  elapsedDays,
  isFocusEditable,
  isWeekStart,
  normalizeWeeklyFocus,
  shiftWeek,
  WEEKLY_FOCUS_MAX,
  type WeekPhase,
  type WeekRange,
  weekPhase,
  weekRange,
} from "@/lib/weekly-review/week";
import { db, type Executor } from "@/server/db/client";
import { weeklyFocus } from "@/server/db/schema";
import { budgetsForMonths } from "./budgets";
import { periodMonthOf, type UserContext } from "./context";
import { DomainError } from "./errors";
import { type HabitWeekProgress, habitsWeekProgress } from "./habits";
import { impulseWeekNights } from "./impulse";
import { journalDaysBetween } from "./journal";
import { listMoodEntries } from "./mood";
import {
  type GoalsWeekActivity,
  goalsWeekActivity,
  listPersonalGoals,
} from "./personal-goals";
import { paidExpensesByCategoryDay } from "./reports";
import { listSleepEntries } from "./sleep";

export {
  WEEKLY_FOCUS_CLOSED,
  WEEKLY_FOCUS_LONG,
  WEEKLY_FOCUS_WEEK_INVALID,
} from "@/lib/weekly-review/messages";

/** The focus of each of the given weeks the person has one for. */
export async function getWeeklyFocus(
  ctx: UserContext,
  weekStarts: readonly string[],
  executor: Executor = db,
): Promise<Map<string, string>> {
  if (weekStarts.length === 0) return new Map();
  const rows = await executor
    .select({ weekStart: weeklyFocus.weekStart, focus: weeklyFocus.focus })
    .from(weeklyFocus)
    .where(
      and(
        eq(weeklyFocus.userId, ctx.userId),
        inArray(weeklyFocus.weekStart, [...weekStarts]),
      ),
    );
  return new Map(rows.map((row) => [row.weekStart, row.focus]));
}

export type WeeklyFocusHub = { current: string | null; next: string | null };

/** The Resumo's "Sua semana": this week's focus and the next one's. */
export async function weeklyFocusHub(
  ctx: UserContext,
): Promise<WeeklyFocusHub> {
  const current = currentWeekStart(ctx.todayIso);
  const next = shiftWeek(current, 1);
  const focus = await getWeeklyFocus(ctx, [current, next]);
  return { current: focus.get(current) ?? null, next: focus.get(next) ?? null };
}

/**
 * Sets the focus of the current or the next week; an empty one removes it
 * and returns the removed text (the toast's "Desfazer"). One statement: the
 * last save wins (a short sentence, no revision to compare).
 */
export async function saveWeeklyFocus(
  ctx: UserContext,
  input: { weekStart: string; focus: string },
  executor: Executor = db,
): Promise<{ focus: string | null; previous: string | null }> {
  const { weekStart } = input;
  if (!isWeekStart(weekStart)) {
    throw new DomainError(WEEKLY_FOCUS_WEEK_INVALID);
  }
  if (!isFocusEditable(weekStart, ctx.todayIso)) {
    throw new DomainError(WEEKLY_FOCUS_CLOSED);
  }
  const focus = normalizeWeeklyFocus(input.focus);
  if (focus !== null && focus.length > WEEKLY_FOCUS_MAX) {
    throw new DomainError(WEEKLY_FOCUS_LONG);
  }
  const key = and(
    eq(weeklyFocus.userId, ctx.userId),
    eq(weeklyFocus.weekStart, weekStart),
  );
  if (focus === null) {
    const [removed] = await executor
      .delete(weeklyFocus)
      .where(key)
      .returning({ focus: weeklyFocus.focus });
    return { focus: null, previous: removed?.focus ?? null };
  }
  await executor
    .insert(weeklyFocus)
    .values({ userId: ctx.userId, weekStart, focus })
    .onConflictDoUpdate({
      target: [weeklyFocus.userId, weeklyFocus.weekStart],
      set: { focus, updatedAt: new Date() },
    });
  return { focus, previous: null };
}

export type WeeklyReview = {
  range: WeekRange;
  phase: WeekPhase;
  /** Days of the week lived so far (7 in a past week). */
  elapsed: number;
  focus: {
    /** The focus of this week. */
    current: string | null;
    /** The focus picked for the week after. */
    next: string | null;
    currentEditable: boolean;
    nextEditable: boolean;
  };
  spending: WeekBudget & {
    previousSpentCents: number;
    /** The `?mes=` of the budgets and the Calendário for this week. */
    month: string;
  };
  mood: { week: WeekMood; previous: WeekMood };
  sleep: { week: WeekSleep; previous: WeekSleep };
  habits: WeekHabits<HabitWeekProgress>;
  goals: GoalsWeekActivity;
  /** Days of the week with a page of the Diário (never any text). */
  journalDays: string[];
  highlights: WeekHighlight[];
  /** Ideas for the next week's focus (only while it can be chosen). */
  suggestions: string[];
  /** Nothing at all was recorded in the week. */
  isEmpty: boolean;
};

/** The review of the week starting `weekStart` (resolved by the page). */
export async function weeklyReview(
  ctx: UserContext,
  weekStart: string,
): Promise<WeeklyReview> {
  const range = weekRange(weekStart);
  const previous = weekRange(shiftWeek(weekStart, -1));
  const next = weekRange(shiftWeek(weekStart, 1));
  const periods = new Map<
    string,
    { month: string; start: string; end: string }
  >();
  for (const day of [range.start, range.end]) {
    const period = periodContaining(parse(day), ctx.monthStartDay);
    const month = isoMonth(period.label);
    periods.set(month, {
      month,
      start: iso(period.start),
      end: iso(period.end),
    });
  }
  const moodTo = range.end < ctx.todayIso ? range.end : ctx.todayIso;

  const [
    expenses,
    budgets,
    moods,
    nights,
    habits,
    goals,
    journalDays,
    focus,
    all,
    lateNights,
  ] = await Promise.all([
    paidExpensesByCategoryDay(ctx, previous.start, range.end),
    budgetsForMonths(ctx, [...periods.keys()]),
    listMoodEntries(ctx, { from: previous.start, to: moodTo }),
    listSleepEntries(ctx, { from: previous.start, to: moodTo }),
    habitsWeekProgress(ctx, range.start),
    goalsWeekActivity(ctx, {
      from: localDayStart(range.start, ctx.timeZone),
      to: localDayStart(next.start, ctx.timeZone),
      start: range.start,
      end: range.end,
      nextStart: next.start,
      nextEnd: next.end,
    }),
    journalDaysBetween(ctx, range.start, range.end),
    getWeeklyFocus(ctx, [range.start, next.start]),
    listPersonalGoals(ctx),
    impulseWeekNights(ctx, range, previous),
  ]);

  const spending = weekBudget({
    start: range.start,
    end: range.end,
    today: ctx.todayIso,
    periods: [...periods.values()],
    budgets,
    expenses: expenses.filter((line) => line.day >= range.start),
  });
  const previousSpentCents = weekBudget({
    start: previous.start,
    end: previous.end,
    today: ctx.todayIso,
    periods: [],
    budgets: [],
    expenses: expenses.filter((line) => line.day <= previous.end),
  }).spentCents;
  const mood = {
    week: weekMood(moods, range, ctx.todayIso),
    previous: weekMood(moods, previous, ctx.todayIso),
  };
  const sleep = {
    week: weekSleep(nights, range, ctx.todayIso),
    previous: weekSleep(nights, previous, ctx.todayIso),
  };
  const habitsWeek = weekHabits(habits, range);
  const phase = weekPhase(range.start, ctx.todayIso);
  const nextEditable = isFocusEditable(next.start, ctx.todayIso);
  const current = focus.get(range.start) ?? null;

  const highlights = weekHighlights({
    phase,
    budget: spending.budget?.total ?? null,
    spentCents: spending.spentCents,
    previousSpentCents,
    habits: habitsWeek,
    mood: mood.week,
    previousMood: mood.previous,
    sleep: sleep.week,
    previousSleep: sleep.previous,
    lateNights: lateNights.week,
    previousLateNights: lateNights.previous,
    goalsCompleted: goals.completed,
    stepsDone: goals.steps.length,
    journalDays: journalDays.length,
  });
  const suggestions = nextEditable
    ? focusSuggestions({
        budgetItems: spending.budget?.items ?? [],
        habits: habitsWeek.habits,
        goals: all.filter((goal) => goal.status === "active"),
        mood: mood.week,
      })
    : [];

  return {
    range,
    phase,
    elapsed: elapsedDays(range, ctx.todayIso),
    focus: {
      current,
      next: focus.get(next.start) ?? null,
      currentEditable: isFocusEditable(range.start, ctx.todayIso),
      nextEditable,
    },
    spending: {
      ...spending,
      previousSpentCents,
      month: periodMonthOf(ctx, range.start),
    },
    mood,
    sleep,
    habits: habitsWeek,
    goals,
    journalDays,
    highlights,
    suggestions,
    isEmpty:
      spending.spentCents === 0 &&
      mood.week.recorded === 0 &&
      sleep.week.recorded === 0 &&
      habitsWeek.target === 0 &&
      goals.steps.length === 0 &&
      goals.completed.length === 0 &&
      journalDays.length === 0 &&
      current === null,
  };
}

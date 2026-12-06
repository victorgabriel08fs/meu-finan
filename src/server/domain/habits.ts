// Habits of the Assistente (flag `assistente_pessoal`): every query is scoped
// by ctx.userId and every id received is checked against it in the same
// query; habit_checks' composite foreign key is the second barrier.
// Sensitive data: never logged.
import {
  and,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  sql,
} from "drizzle-orm";
import { addDays, iso } from "@/lib/finance";
import {
  HABIT_ARCHIVED,
  HABIT_DAY_BEFORE_START,
  HABIT_DAY_OFF,
  HABIT_DAY_OUT,
  HABIT_LIMIT,
  HABIT_NAME_EMPTY,
  HABIT_NAME_LONG,
  HABIT_NAME_TAKEN,
  HABIT_NOT_FOUND,
  HABIT_ORDER_CHANGED,
  HABIT_REMINDER_HOUR_INVALID,
  HABIT_TIMES_INVALID,
  HABIT_WEEKDAYS_EMPTY,
} from "@/lib/habits/messages";
import {
  type HabitMood,
  habitMood,
  windowStart,
} from "@/lib/habits/mood-cross";
import {
  frequencyFromRow,
  frequencyToRow,
  HABIT_CALENDAR_WEEKS,
  HABIT_MOOD_DAYS,
  HABIT_NAME_MAX,
  HABIT_PAST_DAYS,
  HABITS_ACTIVE_MAX,
  type HabitColor,
  type HabitFrequency,
  type HabitIconName,
  isScheduled,
  normalizeHabitName,
} from "@/lib/habits/rules";
import {
  type HabitCalendarDay,
  type HabitStats,
  type HabitWeek,
  habitCalendar,
  habitPeriod,
  habitStats,
  habitWeek,
} from "@/lib/habits/stats";
import {
  type HabitTimeCandidate,
  isHabitReminderHour,
} from "@/lib/notifications/habit-times";
import { db, type Executor } from "@/server/db/client";
import { isUniqueViolation } from "@/server/db/errors";
import { habitChecks, habits } from "@/server/db/schema";
import type { UserContext } from "./context";
import { DomainError } from "./errors";
import { listMoodEntries, type MoodEntry } from "./mood";
import { lockPerson } from "./person-lock";

export {
  HABIT_ARCHIVED,
  HABIT_COLOR_INVALID,
  HABIT_DAY_OFF,
  HABIT_DAY_OUT,
  HABIT_ICON_INVALID,
  HABIT_LIMIT,
  HABIT_NAME_EMPTY,
  HABIT_NAME_LONG,
  HABIT_NAME_TAKEN,
  HABIT_NOT_FOUND,
  HABIT_ORDER_CHANGED,
  HABIT_REMINDER_HOUR_INVALID,
  HABIT_TIMES_INVALID,
  HABIT_WEEKDAYS_EMPTY,
} from "@/lib/habits/messages";

export type Habit = {
  id: string;
  name: string;
  icon: string;
  color: string;
  frequency: HabitFrequency;
  startsOn: string;
  archived: boolean;
  /** Local hour of its reminder; null = none. */
  reminderHour: number | null;
};

export type HabitInput = {
  name: string;
  icon: HabitIconName;
  color: HabitColor;
  frequency: HabitFrequency;
  /**
   * One of HABIT_REMINDER_HOURS or null (no reminder). Left out: none on
   * create, unchanged on update (an old cached app does not clear it).
   */
  reminderHour?: number | null;
};

const columns = {
  id: habits.id,
  name: habits.name,
  icon: habits.icon,
  color: habits.color,
  frequency: habits.frequency,
  weekdays: habits.weekdays,
  timesPerWeek: habits.timesPerWeek,
  startsOn: habits.startsOn,
  archivedAt: habits.archivedAt,
  reminderHour: habits.reminderHour,
};

type HabitRow = {
  id: string;
  name: string;
  icon: string;
  color: string;
  frequency: "daily" | "weekdays" | "weekly";
  weekdays: number | null;
  timesPerWeek: number | null;
  startsOn: string;
  archivedAt: Date | null;
  reminderHour: number | null;
};

function toHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    frequency: frequencyFromRow(row),
    startsOn: row.startsOn,
    archived: row.archivedAt !== null,
    reminderHour: row.reminderHour,
  };
}

function daysAgo(ctx: UserContext, days: number): string {
  return iso(addDays(ctx.today, -days));
}

const owned = (ctx: UserContext, id: string) =>
  and(eq(habits.id, id), eq(habits.userId, ctx.userId));

const sameName = (name: string) =>
  sql`f_unaccent(lower(${habits.name})) = f_unaccent(lower(${name}))`;

function validName(name: string): string {
  const normalized = normalizeHabitName(name);
  if (normalized === "") throw new DomainError(HABIT_NAME_EMPTY);
  if (normalized.length > HABIT_NAME_MAX) {
    throw new DomainError(HABIT_NAME_LONG);
  }
  return normalized;
}

function validSchedule(frequency: HabitFrequency) {
  if (frequency.kind === "weekdays" && frequency.days.length === 0) {
    throw new DomainError(HABIT_WEEKDAYS_EMPTY);
  }
  if (
    frequency.kind === "weekly" &&
    (!Number.isInteger(frequency.times) ||
      frequency.times < 1 ||
      frequency.times > 6)
  ) {
    throw new DomainError(HABIT_TIMES_INVALID);
  }
  return frequencyToRow(frequency);
}

function validReminderHour(
  value: number | null | undefined,
): number | null | undefined {
  if (value === undefined || value === null) return value;
  if (!isHabitReminderHour(value)) {
    throw new DomainError(HABIT_REMINDER_HOUR_INVALID);
  }
  return value;
}

async function activeCount(ctx: UserContext, tx: Executor): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)));
  return row?.n ?? 0;
}

async function nameTaken(
  ctx: UserContext,
  name: string,
  tx: Executor,
  exceptId?: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: habits.id })
    .from(habits)
    .where(
      and(
        eq(habits.userId, ctx.userId),
        isNull(habits.archivedAt),
        sameName(name),
        exceptId ? ne(habits.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function nextSortOrder(ctx: UserContext, tx: Executor): Promise<number> {
  const [row] = await tx
    .select({ last: max(habits.sortOrder) })
    .from(habits)
    .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)));
  return (row?.last ?? -1) + 1;
}

/** Maps the race on the partial unique index to the friendly message. */
async function withNameGuard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isUniqueViolation(error)) throw new DomainError(HABIT_NAME_TAKEN);
    throw error;
  }
}

/** Active habits (or the archived ones) in the person's order. */
export async function listHabits(
  ctx: UserContext,
  { archived }: { archived: boolean },
  executor: Executor = db,
): Promise<Habit[]> {
  const rows = await executor
    .select(columns)
    .from(habits)
    .where(
      and(
        eq(habits.userId, ctx.userId),
        archived ? isNotNull(habits.archivedAt) : isNull(habits.archivedAt),
      ),
    )
    .orderBy(asc(habits.sortOrder), asc(habits.createdAt));
  return rows.map(toHabit);
}

/** One habit of the person, archived included; null for anyone else's. */
export async function getHabit(
  ctx: UserContext,
  id: string,
  executor: Executor = db,
): Promise<Habit | null> {
  const [row] = await executor
    .select(columns)
    .from(habits)
    .where(owned(ctx, id))
    .limit(1);
  return row ? toHabit(row) : null;
}

export async function createHabit(
  ctx: UserContext,
  input: HabitInput,
): Promise<{ id: string; name: string }> {
  const name = validName(input.name);
  const schedule = validSchedule(input.frequency);
  const reminderHour = validReminderHour(input.reminderHour) ?? null;
  return withNameGuard(() =>
    db.transaction(async (tx) => {
      await lockPerson(ctx, tx);
      if ((await activeCount(ctx, tx)) >= HABITS_ACTIVE_MAX) {
        throw new DomainError(HABIT_LIMIT);
      }
      if (await nameTaken(ctx, name, tx)) {
        throw new DomainError(HABIT_NAME_TAKEN);
      }
      const [row] = await tx
        .insert(habits)
        .values({
          userId: ctx.userId,
          name,
          icon: input.icon,
          color: input.color,
          ...schedule,
          reminderHour,
          startsOn: ctx.todayIso,
          sortOrder: await nextSortOrder(ctx, tx),
        })
        .returning({ id: habits.id, name: habits.name });
      return row;
    }),
  );
}

/** Changes name, icon, colour, frequency and reminder; the marks stay. */
export async function updateHabit(
  ctx: UserContext,
  id: string,
  input: HabitInput,
): Promise<{ id: string; name: string }> {
  const name = validName(input.name);
  const schedule = validSchedule(input.frequency);
  const reminderHour = validReminderHour(input.reminderHour);
  return withNameGuard(() =>
    db.transaction(async (tx) => {
      const [current] = await tx
        .select({ archivedAt: habits.archivedAt })
        .from(habits)
        .where(owned(ctx, id))
        .for("update");
      if (!current) throw new DomainError(HABIT_NOT_FOUND);
      if (current.archivedAt === null && (await nameTaken(ctx, name, tx, id))) {
        throw new DomainError(HABIT_NAME_TAKEN);
      }
      await tx
        .update(habits)
        .set({
          name,
          icon: input.icon,
          color: input.color,
          ...schedule,
          ...(reminderHour === undefined ? {} : { reminderHour }),
        })
        .where(owned(ctx, id));
      return { id, name };
    }),
  );
}

/** Takes the habit out of the lists, keeping its history. */
export async function archiveHabit(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  const [row] = await db
    .update(habits)
    .set({ archivedAt: sql`coalesce(${habits.archivedAt}, now())` })
    .where(owned(ctx, id))
    .returning({ name: habits.name });
  if (!row) throw new DomainError(HABIT_NOT_FOUND);
  return row;
}

/** Back to the active list, at its end (limit and name checked again). */
export async function restoreHabit(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  return withNameGuard(() =>
    db.transaction(async (tx) => {
      await lockPerson(ctx, tx);
      const [current] = await tx
        .select({ name: habits.name, archivedAt: habits.archivedAt })
        .from(habits)
        .where(owned(ctx, id))
        .for("update");
      if (!current) throw new DomainError(HABIT_NOT_FOUND);
      if (current.archivedAt === null) return { name: current.name };
      if ((await activeCount(ctx, tx)) >= HABITS_ACTIVE_MAX) {
        throw new DomainError(HABIT_LIMIT);
      }
      if (await nameTaken(ctx, current.name, tx, id)) {
        throw new DomainError(HABIT_NAME_TAKEN);
      }
      await tx
        .update(habits)
        .set({ archivedAt: null, sortOrder: await nextSortOrder(ctx, tx) })
        .where(owned(ctx, id));
      return { name: current.name };
    }),
  );
}

/** Deletes the habit and, by cascade, its marks. */
export async function deleteHabit(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  const [row] = await db
    .delete(habits)
    .where(owned(ctx, id))
    .returning({ name: habits.name });
  if (!row) throw new DomainError(HABIT_NOT_FOUND);
  return row;
}

/** Saves the order of the active habits; `ids` must be exactly that set. */
export async function reorderHabits(
  ctx: UserContext,
  ids: readonly string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: habits.id, sortOrder: habits.sortOrder })
      .from(habits)
      .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)))
      .orderBy(asc(habits.id))
      .for("update");
    const known = new Set(rows.map((row) => row.id));
    const unique = new Set(ids);
    if (
      unique.size !== ids.length ||
      unique.size !== known.size ||
      ids.some((id) => !known.has(id))
    ) {
      throw new DomainError(HABIT_ORDER_CHANGED);
    }
    for (const row of rows) {
      const sortOrder = ids.indexOf(row.id);
      if (sortOrder === row.sortOrder) continue;
      await tx.update(habits).set({ sortOrder }).where(owned(ctx, row.id));
    }
  });
}

/**
 * Sets whether `day` is done (the desired state, never a toggle: repeating it
 * changes nothing). Only today and the 6 days before, from the habit's
 * start on; never a day the habit is not planned for, nor an archived habit.
 */
export async function setHabitCheck(
  ctx: UserContext,
  input: { habitId: string; day: string; done: boolean },
): Promise<{ habitId: string; day: string; done: boolean }> {
  const { habitId, day, done } = input;
  if (day > ctx.todayIso || day < daysAgo(ctx, HABIT_PAST_DAYS)) {
    throw new DomainError(HABIT_DAY_OUT);
  }
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select(columns)
      .from(habits)
      .where(owned(ctx, habitId))
      .for("share");
    if (!row) throw new DomainError(HABIT_NOT_FOUND);
    if (row.archivedAt !== null) throw new DomainError(HABIT_ARCHIVED);
    if (day < row.startsOn) throw new DomainError(HABIT_DAY_BEFORE_START);
    if (!isScheduled(frequencyFromRow(row), day)) {
      throw new DomainError(HABIT_DAY_OFF);
    }
    if (done) {
      await tx
        .insert(habitChecks)
        .values({ userId: ctx.userId, habitId, day })
        .onConflictDoNothing();
    } else {
      await tx
        .delete(habitChecks)
        .where(
          and(
            eq(habitChecks.userId, ctx.userId),
            eq(habitChecks.habitId, habitId),
            eq(habitChecks.day, day),
          ),
        );
    }
  });
  return { habitId, day, done };
}

/** Every mark of the given habits (the whole history: the streak needs it). */
export async function loadChecks(
  ctx: UserContext,
  habitIds: readonly string[],
  executor: Executor = db,
): Promise<Map<string, string[]>> {
  const byHabit = new Map<string, string[]>(habitIds.map((id) => [id, []]));
  if (habitIds.length === 0) return byHabit;
  const rows = await executor
    .select({ habitId: habitChecks.habitId, day: habitChecks.day })
    .from(habitChecks)
    .where(
      and(
        eq(habitChecks.userId, ctx.userId),
        inArray(habitChecks.habitId, [...habitIds]),
      ),
    );
  for (const row of rows) byHabit.get(row.habitId)?.push(row.day);
  return byHabit;
}

export type HabitSummary = Habit & { stats: HabitStats; checks: string[] };

function summarize(
  ctx: UserContext,
  habit: Habit,
  checks: string[],
): HabitSummary {
  return {
    ...habit,
    checks,
    stats: habitStats({
      frequency: habit.frequency,
      startsOn: habit.startsOn,
      checks,
      today: ctx.todayIso,
    }),
  };
}

/**
 * The active habits with a reminder hour, as the job wants them: the hour
 * and today's state only, never the id or the name.
 */
export async function habitTimeCandidates(
  ctx: UserContext,
  executor: Executor = db,
): Promise<HabitTimeCandidate[]> {
  const rows = await executor
    .select(columns)
    .from(habits)
    .where(
      and(
        eq(habits.userId, ctx.userId),
        isNull(habits.archivedAt),
        isNotNull(habits.reminderHour),
      ),
    );
  const checks = await loadChecks(
    ctx,
    rows.map((row) => row.id),
    executor,
  );
  return rows.flatMap((row) => {
    if (row.reminderHour === null) return [];
    const { stats } = summarize(ctx, toHabit(row), checks.get(row.id) ?? []);
    return [
      {
        hour: row.reminderHour,
        dueToday: stats.dueToday,
        doneToday: stats.doneToday,
      },
    ];
  });
}

export type HabitsOverview = {
  active: HabitSummary[];
  archived: Habit[];
  limitReached: boolean;
};

export async function habitsOverview(
  ctx: UserContext,
): Promise<HabitsOverview> {
  const [active, archived] = await Promise.all([
    listHabits(ctx, { archived: false }),
    listHabits(ctx, { archived: true }),
  ]);
  const checks = await loadChecks(
    ctx,
    active.map((habit) => habit.id),
  );
  return {
    active: active.map((habit) =>
      summarize(ctx, habit, checks.get(habit.id) ?? []),
    ),
    archived,
    limitReached: active.length >= HABITS_ACTIVE_MAX,
  };
}

/** Today's habits (done ones included) and how many are still pending. */
export function habitsDueToday(active: readonly HabitSummary[]) {
  const due = active.filter((habit) => habit.stats.dueToday);
  return {
    habits: due,
    pending: due.filter((habit) => !habit.stats.doneToday).length,
  };
}

export async function habitsToday(ctx: UserContext) {
  const { active } = await habitsOverview(ctx);
  return { ...habitsDueToday(active), total: active.length };
}

/** Mood of the habit's window as the pure comparison wants it. */
function moodOf(
  ctx: UserContext,
  habit: HabitSummary,
  moods: readonly MoodEntry[],
): HabitMood {
  return habitMood({
    frequency: habit.frequency,
    effectiveStart: habit.stats.effectiveStart,
    checks: habit.checks,
    moods: moods.map((entry) => ({ date: entry.day, level: entry.level })),
    from: windowStart(ctx.todayIso, HABIT_MOOD_DAYS),
    to: ctx.todayIso,
  });
}

/** The mood entries of the comparison's window. */
export function habitMoodEntries(ctx: UserContext) {
  return listMoodEntries(ctx, {
    from: windowStart(ctx.todayIso, HABIT_MOOD_DAYS),
    to: ctx.todayIso,
  });
}

/** Each active habit with its mood comparison (the hub picks one). */
export function habitsWithMood(
  ctx: UserContext,
  active: readonly HabitSummary[],
  moods: readonly MoodEntry[],
) {
  return active.map((habit) => ({ habit, mood: moodOf(ctx, habit, moods) }));
}

export type HabitDetail = {
  habit: HabitSummary;
  calendar: HabitCalendarDay[][];
  mood: HabitMood;
  /** No mood recorded in the window at all. */
  noMood: boolean;
};

export async function habitDetail(
  ctx: UserContext,
  id: string,
): Promise<HabitDetail | null> {
  const habit = await getHabit(ctx, id);
  if (!habit) return null;
  const [checks, moods] = await Promise.all([
    loadChecks(ctx, [habit.id]),
    habitMoodEntries(ctx),
  ]);
  const summary = summarize(ctx, habit, checks.get(habit.id) ?? []);
  return {
    habit: summary,
    calendar: habitCalendar({
      frequency: habit.frequency,
      startsOn: habit.startsOn,
      checks: summary.checks,
      today: ctx.todayIso,
      weeks: HABIT_CALENDAR_WEEKS,
    }),
    mood: moodOf(ctx, summary, moods),
    noMood: moods.length === 0,
  };
}

export type HabitDone = {
  id: string;
  name: string;
  icon: string;
  color: string;
};

/**
 * The habits marked on `day`, archived ones included (it is history), in the
 * person's order. The join also matches the person, as the composite key.
 */
export async function habitsDoneOn(
  ctx: UserContext,
  day: string,
  executor: Executor = db,
): Promise<HabitDone[]> {
  return executor
    .select({
      id: habits.id,
      name: habits.name,
      icon: habits.icon,
      color: habits.color,
    })
    .from(habitChecks)
    .innerJoin(
      habits,
      and(
        eq(habits.id, habitChecks.habitId),
        eq(habits.userId, habitChecks.userId),
      ),
    )
    .where(and(eq(habitChecks.userId, ctx.userId), eq(habitChecks.day, day)))
    .orderBy(asc(habits.sortOrder), asc(habits.createdAt));
}

export type HabitWeekProgress = {
  id: string;
  name: string;
  icon: string;
  color: string;
  weekly: boolean;
  week: HabitWeek;
};

/**
 * The active habits' week starting `monday` (the weekly review), in the
 * person's order; habits created after that week stay out. Uses each habit's
 * current frequency (its history is not kept) and leaves archived habits out,
 * so an old week may read a little differently from how it was.
 */
export async function habitsWeekProgress(
  ctx: UserContext,
  monday: string,
): Promise<HabitWeekProgress[]> {
  const active = await listHabits(ctx, { archived: false });
  const checks = await loadChecks(
    ctx,
    active.map((habit) => habit.id),
  );
  return active
    .map((habit) => ({
      id: habit.id,
      name: habit.name,
      icon: habit.icon,
      color: habit.color,
      weekly: habit.frequency.kind === "weekly",
      week: habitWeek({
        frequency: habit.frequency,
        startsOn: habit.startsOn,
        checks: checks.get(habit.id) ?? [],
        today: ctx.todayIso,
        monday,
      }),
    }))
    .filter((habit) => habit.week.target > 0);
}

export type HabitPeriodProgress = {
  id: string;
  name: string;
  icon: string;
  color: string;
  done: number;
  target: number;
};

/**
 * The active habits over [start, end] (a month's period, the monthly recap),
 * in the person's order, only those with something planned. As
 * `habitsWeekProgress`: each habit's current frequency, archived ones left
 * out, so an old month may read a little differently from how it was.
 */
export async function habitsPeriodProgress(
  ctx: UserContext,
  range: { start: string; end: string },
): Promise<HabitPeriodProgress[]> {
  const active = await listHabits(ctx, { archived: false });
  const checks = await loadChecks(
    ctx,
    active.map((habit) => habit.id),
  );
  return active.flatMap((habit) => {
    const { done, target } = habitPeriod({
      frequency: habit.frequency,
      startsOn: habit.startsOn,
      checks: checks.get(habit.id) ?? [],
      today: ctx.todayIso,
      from: range.start,
      to: range.end,
    });
    return target > 0
      ? [
          {
            id: habit.id,
            name: habit.name,
            icon: habit.icon,
            color: habit.color,
            done,
            target,
          },
        ]
      : [];
  });
}

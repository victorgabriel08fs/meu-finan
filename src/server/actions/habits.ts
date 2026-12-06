"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  HABIT_COLORS,
  HABIT_ICON_NAMES,
  HABIT_NAME_MAX,
  HABIT_TIMES_MAX,
  HABITS_ACTIVE_MAX,
  type HabitFrequency,
  type Weekday,
} from "@/lib/habits/rules";
import { isHabitReminderHour } from "@/lib/notifications/habit-times";
import { getUserContext } from "@/server/domain/context";
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  HABIT_COLOR_INVALID,
  HABIT_ICON_INVALID,
  HABIT_NAME_EMPTY,
  HABIT_NAME_LONG,
  HABIT_REMINDER_HOUR_INVALID,
  HABIT_TIMES_INVALID,
  HABIT_WEEKDAYS_EMPTY,
  reorderHabits,
  restoreHabit,
  setHabitCheck,
  updateHabit,
} from "@/server/domain/habits";
import { assistantAction } from "./assistant-action";
import { idSchema, isoDate } from "./schemas";

// Habits of the Assistente (flag `assistente_pessoal`). The session gives
// whose; every id is checked against it by the domain.

const frequency = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("daily") }),
  z.object({
    kind: z.literal("weekdays"),
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1, { error: HABIT_WEEKDAYS_EMPTY })
      .max(7),
  }),
  z.object({
    kind: z.literal("weekly"),
    times: z
      .number({ error: HABIT_TIMES_INVALID })
      .int({ error: HABIT_TIMES_INVALID })
      .min(1, { error: HABIT_TIMES_INVALID })
      .max(HABIT_TIMES_MAX, { error: HABIT_TIMES_INVALID }),
  }),
]);

const habitFields = {
  name: z
    .string()
    .trim()
    .min(1, { error: HABIT_NAME_EMPTY })
    .max(HABIT_NAME_MAX, { error: HABIT_NAME_LONG }),
  icon: z.enum(HABIT_ICON_NAMES, { error: HABIT_ICON_INVALID }),
  color: z.enum(HABIT_COLORS, { error: HABIT_COLOR_INVALID }),
  frequency,
  /** Null = no reminder; left out = unchanged on update. */
  reminderHour: z
    .number({ error: HABIT_REMINDER_HOUR_INVALID })
    .int({ error: HABIT_REMINDER_HOUR_INVALID })
    .refine(isHabitReminderHour, { error: HABIT_REMINDER_HOUR_INVALID })
    .nullable()
    .optional(),
};

function toFrequency(input: z.infer<typeof frequency>): HabitFrequency {
  if (input.kind === "weekdays") {
    return { kind: "weekdays", days: [...new Set(input.days)] as Weekday[] };
  }
  return input;
}

export const createHabitAction = assistantAction
  .inputSchema(z.object(habitFields))
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const habit = await createHabit(ctx, {
      ...parsedInput,
      frequency: toFrequency(parsedInput.frequency),
    });
    refresh();
    return habit;
  });

export const updateHabitAction = assistantAction
  .inputSchema(z.object({ id: idSchema, ...habitFields }))
  .action(async ({ parsedInput: { id, ...input }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const habit = await updateHabit(ctx, id, {
      ...input,
      frequency: toFrequency(input.frequency),
    });
    refresh();
    return habit;
  });

export const archiveHabitAction = assistantAction
  .inputSchema(z.object({ id: idSchema }))
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const habit = await archiveHabit(ctx, id);
    refresh();
    return habit;
  });

export const restoreHabitAction = assistantAction
  .inputSchema(z.object({ id: idSchema }))
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const habit = await restoreHabit(ctx, id);
    refresh();
    return habit;
  });

export const deleteHabitAction = assistantAction
  .inputSchema(z.object({ id: idSchema }))
  .action(async ({ parsedInput: { id }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const habit = await deleteHabit(ctx, id);
    refresh();
    return habit;
  });

export const reorderHabitsAction = assistantAction
  .inputSchema(z.object({ ids: z.array(idSchema).max(HABITS_ACTIVE_MAX) }))
  .action(async ({ parsedInput: { ids }, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    await reorderHabits(ctx, ids);
    refresh();
  });

/** Marks or unmarks a day: the desired state, so a retry changes nothing. */
export const setHabitCheckAction = assistantAction
  .inputSchema(z.object({ habitId: idSchema, day: isoDate, done: z.boolean() }))
  .action(async ({ parsedInput, ctx: { user } }) => {
    const ctx = await getUserContext(user.id);
    const result = await setHabitCheck(ctx, parsedInput);
    refresh();
    return result;
  });

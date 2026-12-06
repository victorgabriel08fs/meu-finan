// The Assistente's notices (flag `assistente_pessoal`, with its consent): the
// person's choice (assistant_reminders), who the crons of
// /api/cron/assistant/[slot] remind and whether there is something to remind
// today. No texts here (src/lib/notifications/assistant.ts) and no sending
// (src/server/assistant-reminders.ts). Every read takes the person's own id
// or context; nothing is logged but counts.
import { and, count, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import type { Flags } from "@/lib/flags/registry";
import { needsAssistantConsent } from "@/lib/legal/assistant-consent";
import {
  type AssistantReminder,
  type AssistantReminderSettings,
  anyAssistantReminderOn,
  resolveAssistantReminderSettings,
} from "@/lib/notifications/assistant";
import { weeklyCardState } from "@/lib/weekly-review/week";
import { db, type Executor } from "@/server/db/client";
import {
  assistantConsents,
  assistantReminders,
  habits,
  pushSubscriptions,
  user,
} from "@/server/db/schema";
import type { UserContext } from "./context";
import { habitsToday } from "./habits";
import { getJournalEntry } from "./journal";
import { getMoodEntry } from "./mood";
import { weeklyFocusHub } from "./weekly-review";

const settingsColumns = {
  weeklyReview: assistantReminders.weeklyReview,
  mood: assistantReminders.mood,
  moodHour: assistantReminders.moodHour,
  habits: assistantReminders.habits,
  habitsHour: assistantReminders.habitsHour,
  journal: assistantReminders.journal,
  journalHour: assistantReminders.journalHour,
};

/** The person's choice; the defaults when they never changed it. */
export async function getAssistantReminderSettings(
  userId: string,
  executor: Executor = db,
): Promise<AssistantReminderSettings> {
  const [row] = await executor
    .select(settingsColumns)
    .from(assistantReminders)
    .where(eq(assistantReminders.userId, userId))
    .limit(1);
  return resolveAssistantReminderSettings(row ?? null);
}

/** Saves the whole choice in one statement: the last one saved wins. */
export async function saveAssistantReminderSettings(
  userId: string,
  settings: AssistantReminderSettings,
  executor: Executor = db,
): Promise<void> {
  const values = {
    weeklyReview: settings.weeklyReview,
    mood: settings.mood.on,
    moodHour: settings.mood.hour,
    habits: settings.habits.on,
    habitsHour: settings.habits.hour,
    journal: settings.journal.on,
    journalHour: settings.journal.hour,
  };
  await executor
    .insert(assistantReminders)
    .values({ userId, ...values })
    .onConflictDoUpdate({
      target: assistantReminders.userId,
      set: { ...values, updatedAt: new Date() },
    });
}

export type AssistantReminderRecipient = {
  userId: string;
  settings: AssistantReminderSettings;
  /** At least one device receives the person's notifications. */
  hasDevice: boolean;
  /** At least one active habit has a reminder hour (habit-times.ts). */
  hasHabitTimes: boolean;
};

/**
 * People with a current consent to the Assistente (not revoked, the current
 * text), blocked accounts left out, with their choice and whether a device
 * receives their notifications and whether a habit of theirs has a reminder
 * hour. The flags are checked by the caller
 * (isAssistantReminderRecipient), and sendPush checks notificacoes_push again.
 */
export async function listAssistantReminderRecipients(): Promise<
  AssistantReminderRecipient[]
> {
  const rows = await db
    .select({
      userId: assistantConsents.userId,
      version: assistantConsents.version,
      grantedAt: assistantConsents.grantedAt,
      ...settingsColumns,
      devices: count(pushSubscriptions.id),
    })
    .from(assistantConsents)
    .innerJoin(user, eq(user.id, assistantConsents.userId))
    .leftJoin(
      assistantReminders,
      eq(assistantReminders.userId, assistantConsents.userId),
    )
    .leftJoin(
      pushSubscriptions,
      eq(pushSubscriptions.userId, assistantConsents.userId),
    )
    .where(
      and(
        isNull(assistantConsents.revokedAt),
        or(isNull(user.banned), eq(user.banned, false)),
      ),
    )
    .groupBy(
      assistantConsents.userId,
      assistantConsents.version,
      assistantConsents.grantedAt,
      ...Object.values(settingsColumns),
    )
    .orderBy(assistantConsents.userId);
  const current = rows.filter(
    (row) =>
      !needsAssistantConsent({
        version: row.version,
        grantedAt: row.grantedAt,
        revokedAt: null,
      }),
  );
  const withHabitTimes = await peopleWithHabitTimes(
    current.map((row) => row.userId),
  );
  return current.map((row) => ({
    userId: row.userId,
    // A left join without a row gives nulls: the defaults.
    settings: resolveAssistantReminderSettings(
      row.weeklyReview === null
        ? null
        : {
            weeklyReview: row.weeklyReview,
            mood: row.mood ?? false,
            moodHour: row.moodHour ?? 0,
            habits: row.habits ?? false,
            habitsHour: row.habitsHour ?? 0,
            journal: row.journal ?? false,
            journalHour: row.journalHour ?? 0,
          },
    ),
    hasDevice: row.devices > 0,
    hasHabitTimes: withHabitTimes.has(row.userId),
  }));
}

/** Which of these people have an active habit with a reminder hour. */
async function peopleWithHabitTimes(
  userIds: readonly string[],
): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await db
    .selectDistinct({ userId: habits.userId })
    .from(habits)
    .where(
      and(
        inArray(habits.userId, [...userIds]),
        isNull(habits.archivedAt),
        isNotNull(habits.reminderHour),
      ),
    );
  return new Set(rows.map((row) => row.userId));
}

/**
 * Who the Assistente's notices go to: the flags assistente_pessoal and
 * notificacoes_push, at least one notice on or a habit with a reminder hour,
 * and a device or the bell (central_notificacoes).
 */
export function isAssistantReminderRecipient(
  recipient: AssistantReminderRecipient,
  flags: Flags | undefined,
): boolean {
  if (!flags?.assistente_pessoal || !flags.notificacoes_push) return false;
  if (!recipient.hasDevice && !flags.central_notificacoes) return false;
  return anyAssistantReminderOn(recipient.settings) || recipient.hasHabitTimes;
}

/**
 * Whether there is something to remind today: the next week's focus not
 * chosen on a weekend (the Resumo's card asks for the review), no mood
 * today, a habit of today still unmarked (one with a reminder hour of its
 * own is left to that reminder), no page of the Diário today.
 */
export async function assistantReminderPending(
  ctx: UserContext,
  reminder: AssistantReminder,
): Promise<boolean> {
  switch (reminder) {
    case "assistant_weekly_review": {
      const focus = await weeklyFocusHub(ctx);
      return (
        weeklyCardState({
          todayIso: ctx.todayIso,
          hasCurrentFocus: focus.current !== null,
          hasNextFocus: focus.next !== null,
        }) === "review_weekend"
      );
    }
    case "assistant_mood":
      return (await getMoodEntry(ctx, ctx.todayIso)) === null;
    case "assistant_habits":
      return (await habitsToday(ctx)).habits.some(
        (habit) => !habit.stats.doneToday && habit.reminderHour === null,
      );
    case "assistant_journal":
      return (await getJournalEntry(ctx, ctx.todayIso)) === null;
  }
}

/**
 * The Assistente's notices (flag `assistente_pessoal`, with its consent):
 * Revisão da semana, Humor do dia, Hábitos de hoje and Diário. Each one is
 * on or off and the daily ones have an hour of their own; the crons of
 * /api/cron/assistant/[slot] run at each possible hour (vercel.json) and send
 * what is due by the person's own clock. The texts are fixed: never anything
 * the person recorded. A habit's reminder at its own hour lives in
 * habit-times.ts. Pure; "now" is always an argument.
 */
import { TZDate } from "@date-fns/tz";
import { dayOfWeek, parse } from "@/lib/finance/dates";

/** In the order they are sent. */
export const ASSISTANT_REMINDERS = [
  "assistant_weekly_review",
  "assistant_mood",
  "assistant_habits",
  "assistant_journal",
] as const;
export type AssistantReminder = (typeof ASSISTANT_REMINDERS)[number];

export function isAssistantReminder(
  value: unknown,
): value is AssistantReminder {
  return (
    typeof value === "string" &&
    (ASSISTANT_REMINDERS as readonly string[]).includes(value)
  );
}

/** Brasília hours of the crons (vercel.json, checked by a test). */
export const ASSISTANT_CRON_SLOTS = [14, 17, 19, 20, 21, 22] as const;

/** The UTC hour of a Brasília hour (UTC-3, no daylight saving time). */
export const slotUtcHour = (slot: number) => (slot + 3) % 24;

/** "14" is a slot; "014", "15" or "x" are not. */
export function isAssistantCronSlot(value: string): boolean {
  return (ASSISTANT_CRON_SLOTS as readonly number[]).some(
    (slot) => String(slot) === value,
  );
}

export const MOOD_REMINDER_HOURS = [14, 17, 20] as const;
export const HABITS_REMINDER_HOURS = [19, 20, 21] as const;
export const JOURNAL_REMINDER_HOURS = [20, 21, 22] as const;
export type MoodReminderHour = (typeof MOOD_REMINDER_HOURS)[number];
export type HabitsReminderHour = (typeof HABITS_REMINDER_HOURS)[number];
export type JournalReminderHour = (typeof JOURNAL_REMINDER_HOURS)[number];

/** Saturday and Sunday, from this hour. */
export const WEEKLY_REVIEW_REMINDER_HOUR = 17;
/** Nothing goes out from this local hour on (the Assistente's quiet hours). */
export const ASSISTANT_LATEST_HOUR = 23;

export type AssistantReminderSettings = {
  weeklyReview: boolean;
  mood: { on: boolean; hour: MoodReminderHour };
  habits: { on: boolean; hour: HabitsReminderHour };
  journal: { on: boolean; hour: JournalReminderHour };
};

/** Without a choice: only the weekly review, at most twice a weekend. */
export const DEFAULT_ASSISTANT_REMINDER_SETTINGS: AssistantReminderSettings = {
  weeklyReview: true,
  mood: { on: false, hour: 14 },
  habits: { on: false, hour: 20 },
  journal: { on: false, hour: 21 },
};

/** The columns of an assistant_reminders row. */
export type AssistantRemindersRow = {
  weeklyReview: boolean;
  mood: boolean;
  moodHour: number;
  habits: boolean;
  habitsHour: number;
  journal: boolean;
  journalHour: number;
};

function hourIn<T extends number>(
  hours: readonly T[],
  value: number,
  fallback: T,
): T {
  return (hours as readonly number[]).includes(value) ? (value as T) : fallback;
}

/** A row (or none) → the settings; an hour no longer offered → the default one. */
export function resolveAssistantReminderSettings(
  row: AssistantRemindersRow | null | undefined,
): AssistantReminderSettings {
  const d = DEFAULT_ASSISTANT_REMINDER_SETTINGS;
  if (!row) return d;
  return {
    weeklyReview: row.weeklyReview,
    mood: {
      on: row.mood,
      hour: hourIn(MOOD_REMINDER_HOURS, row.moodHour, d.mood.hour),
    },
    habits: {
      on: row.habits,
      hour: hourIn(HABITS_REMINDER_HOURS, row.habitsHour, d.habits.hour),
    },
    journal: {
      on: row.journal,
      hour: hourIn(JOURNAL_REMINDER_HOURS, row.journalHour, d.journal.hour),
    },
  };
}

/** The hour (0–23) at `at` in the person's time zone. */
export function localHourIn(at: number, timeZone: string): number {
  return new TZDate(at, timeZone).getHours();
}

/** The hour a notice is due from; null when it is off. */
export function reminderHour(
  settings: AssistantReminderSettings,
  reminder: AssistantReminder,
): number | null {
  switch (reminder) {
    case "assistant_weekly_review":
      return settings.weeklyReview ? WEEKLY_REVIEW_REMINDER_HOUR : null;
    case "assistant_mood":
      return settings.mood.on ? settings.mood.hour : null;
    case "assistant_habits":
      return settings.habits.on ? settings.habits.hour : null;
    case "assistant_journal":
      return settings.journal.on ? settings.journal.hour : null;
  }
}

function isWeekend(todayIso: string): boolean {
  const weekday = dayOfWeek(parse(todayIso));
  return weekday === 6 || weekday === 0;
}

/**
 * The notices due now by the clock: on, from their hour to the quiet hours,
 * the review only on Saturday and Sunday. Whether there is something to
 * remind (and whether it already went out today) is checked by the server.
 */
export function dueAssistantReminders(
  settings: AssistantReminderSettings,
  { localHour, todayIso }: { localHour: number; todayIso: string },
): AssistantReminder[] {
  if (localHour >= ASSISTANT_LATEST_HOUR) return [];
  return ASSISTANT_REMINDERS.filter((reminder) => {
    const hour = reminderHour(settings, reminder);
    if (hour === null || localHour < hour) return false;
    return reminder !== "assistant_weekly_review" || isWeekend(todayIso);
  });
}

export function anyAssistantReminderOn(
  settings: AssistantReminderSettings,
): boolean {
  return ASSISTANT_REMINDERS.some(
    (reminder) => reminderHour(settings, reminder) !== null,
  );
}

/** Fixed texts, for the lock screen too: never anything the person recorded. */
export const ASSISTANT_REMINDER_MESSAGES: Record<
  AssistantReminder,
  { title: string; body: string }
> = {
  assistant_weekly_review: {
    title: "Revise a sua semana",
    body: "Veja como foi e escolha o foco da próxima.",
  },
  assistant_mood: {
    title: "Como está o seu dia?",
    body: "Leva um toque para registrar.",
  },
  assistant_habits: {
    title: "Hábitos de hoje",
    body: "Falta marcar algum hábito do dia.",
  },
  assistant_journal: {
    title: "Um minuto para o diário",
    body: "Escreva algumas linhas sobre hoje.",
  },
};

/** Where a tap leads: the screen of the area (the Diário on today's page). */
export function assistantReminderUrl(
  reminder: AssistantReminder,
  todayIso: string,
): string {
  switch (reminder) {
    case "assistant_weekly_review":
      return "/assistente/semana";
    case "assistant_mood":
      return "/assistente/humor";
    case "assistant_habits":
      return "/assistente/habitos";
    case "assistant_journal":
      return `/assistente/diario/${todayIso}`;
  }
}

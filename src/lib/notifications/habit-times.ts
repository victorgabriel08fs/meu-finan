/**
 * The reminder of a habit at its own hour (flag `assistente_pessoal`, with
 * its consent): each active habit may have one hour, chosen among the hours
 * the Assistente's crons run at. A run of /api/cron/assistant/[slot] sends
 * at most one reminder per person, grouping every habit due by then, and at
 * most HABIT_TIME_NOTICES_PER_DAY a day. The texts are fixed: never the
 * habit's name (the lock screen is seen by others). Pure; "now" is always an
 * argument.
 */
import { ASSISTANT_CRON_SLOTS, ASSISTANT_LATEST_HOUR } from "./assistant";

/**
 * The hours a habit can have: the crons' (vercel.json). Adding a cron there
 * and in ASSISTANT_CRON_SLOTS offers its hour here too, with no migration.
 */
export const HABIT_REMINDER_HOURS = ASSISTANT_CRON_SLOTS;
export type HabitReminderHour = (typeof HABIT_REMINDER_HOURS)[number];

export function isHabitReminderHour(
  value: unknown,
): value is HabitReminderHour {
  return (
    typeof value === "number" &&
    (HABIT_REMINDER_HOURS as readonly number[]).includes(value)
  );
}

/** The hour a new reminder starts at. */
export const DEFAULT_HABIT_REMINDER_HOUR: HabitReminderHour = 20;

/** At most this many habit reminders per person and local day. */
export const HABIT_TIME_NOTICES_PER_DAY = 3;

/** Its type in the bell and in the notifications table. */
export const HABIT_TIME_NOTICE = "assistant_habit_time" as const;

/** Where a tap leads. */
export const HABIT_TIME_URL = "/assistente/habitos";

export type HabitTimeCandidate = {
  hour: number;
  /** Planned for today (for "N times a week": the week's goal not met yet). */
  dueToday: boolean;
  doneToday: boolean;
};

/**
 * The reminder due now: today's unmarked habits whose hour has come and is
 * later than every hour already reminded today, before the quiet hours, with
 * fewer than HABIT_TIME_NOTICES_PER_DAY sent. All of them go in one notice,
 * keyed by the latest hour, so a late run makes up the earlier ones at once.
 */
export function dueHabitTime(
  candidates: readonly HabitTimeCandidate[],
  { localHour, sentHours }: { localHour: number; sentHours: readonly number[] },
): { hour: number; count: number } | null {
  if (localHour >= ASSISTANT_LATEST_HOUR) return null;
  if (sentHours.length >= HABIT_TIME_NOTICES_PER_DAY) return null;
  const lastSent = Math.max(-1, ...sentHours);
  const due = candidates.filter(
    (candidate) =>
      candidate.dueToday &&
      !candidate.doneToday &&
      candidate.hour <= localHour &&
      candidate.hour > lastSent,
  );
  if (due.length === 0) return null;
  return {
    hour: Math.max(...due.map((candidate) => candidate.hour)),
    count: due.length,
  };
}

/** `assistant_habit_time:2026-12-06:19`: the unique key turns away a second run. */
export function habitTimeDedupeKey(date: string, hour: number): string {
  return `${HABIT_TIME_NOTICE}:${date}:${hour}`;
}

/** The hour back from a key of `date`; null for any other key. */
export function habitTimeKeyHour(key: string, date: string): number | null {
  const prefix = `${HABIT_TIME_NOTICE}:${date}:`;
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  if (!/^\d{1,2}$/.test(rest)) return null;
  const hour = Number(rest);
  return hour <= 23 ? hour : null;
}

/** Fixed texts, for the lock screen too: never the habit's name. */
export function habitTimeMessage(count: number): {
  title: string;
  body: string;
} {
  return count <= 1
    ? { title: "Hora do seu hábito", body: "Quando der, é só marcar por aqui." }
    : {
        title: "Hora dos seus hábitos",
        body: `São ${count} para agora. Quando der, é só marcar por aqui.`,
      };
}

/** "entre 19h e 20h": the cron runs at any minute of its hour. */
export function habitReminderRange(hour: number): string {
  return `entre ${hour}h e ${(hour + 1) % 24}h`;
}

/** "Chega entre 19h e 20h" (the sheet's hint). */
export function habitReminderWindow(hour: number): string {
  return `Chega ${habitReminderRange(hour)}`;
}

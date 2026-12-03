import { TZDate } from "@date-fns/tz";

/**
 * Mood of the Assistente (doc 02 §6.21): the five levels, their labels and the
 * limits shared by the screens, the actions and the domain. Pure.
 */
export const MOOD_LEVELS = [1, 2, 3, 4, 5] as const;

export type MoodLevel = (typeof MOOD_LEVELS)[number];

/** Longest note (characters), as the `mood_entries_note_check` constraint. */
export const MOOD_NOTE_MAX = 140;

/** Days listed in the history, today included. */
export const MOOD_HISTORY_DAYS = 30;

/** Oldest day the server accepts, in days before today. */
export const MOOD_PAST_LIMIT_DAYS = 365;

/**
 * Local hour from which the Início asks "Como você está hoje?": the mood of a
 * day is clearer from the middle of it on (owner's decision). The Assistente
 * itself takes a mood at any hour.
 */
export const MOOD_CHECK_IN_FROM_HOUR = 14;

/** Whether the Início check-in shows at `at` in the person's time zone. */
export function isMoodCheckInTime(at: number, timeZone: string): boolean {
  return new TZDate(at, timeZone).getHours() >= MOOD_CHECK_IN_FROM_HOUR;
}

/** Window of "Você gasta mais em dias ruins?", today included. */
export const MOOD_INSIGHT_DAYS = 90;

export const MOOD_LABELS: Record<MoodLevel, string> = {
  1: "Muito mal",
  2: "Mal",
  3: "Mais ou menos",
  4: "Bem",
  5: "Muito bem",
};

export function isMoodLevel(value: unknown): value is MoodLevel {
  return (
    typeof value === "number" &&
    (MOOD_LEVELS as readonly number[]).includes(value)
  );
}

/** Trims and collapses spaces; an empty note is no note. */
export function normalizeMoodNote(
  note: string | null | undefined,
): string | null {
  const normalized = (note ?? "").replace(/\s+/g, " ").trim();
  return normalized === "" ? null : normalized;
}

const averageFormat = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** An average mood with one decimal: 4.06 → "4,1". */
export function formatMoodAverage(value: number): string {
  return averageFormat.format(value);
}

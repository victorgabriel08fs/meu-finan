/**
 * Sleep and energy of the Assistente (flag `assistente_pessoal`): the levels,
 * the limits of the hours slept and the steps of the Início check-in, shared
 * by the screens, the actions and the domain. One entry per person and day,
 * the day the night ended. Pure.
 */
import { MOOD_CHECK_IN_FROM_HOUR } from "@/lib/mood/levels";

export const SLEEP_LEVELS = [1, 2, 3, 4, 5] as const;

export type SleepLevel = (typeof SLEEP_LEVELS)[number];

export function isSleepLevel(value: unknown): value is SleepLevel {
  return (
    typeof value === "number" &&
    (SLEEP_LEVELS as readonly number[]).includes(value)
  );
}

/** The stepper moves by half an hour. */
export const SLEEP_STEP_MINUTES = 30;
/** 16h (the database check accepts up to 1440). */
export const SLEEP_MAX_MINUTES = 960;
/** 7h, when there is no recent entry. */
export const SLEEP_DEFAULT_MINUTES = 420;
/** The stepper starts at the last entry of these days. */
export const SLEEP_DEFAULT_LOOKBACK_DAYS = 14;
/** Oldest day the server accepts, in days before today. */
export const SLEEP_PAST_LIMIT_DAYS = 365;
/** Days listed in the history, today included. */
export const SLEEP_HISTORY_DAYS = 30;
/** Days of the summary ("Últimos 7 dias"), today included. */
export const SLEEP_GLANCE_DAYS = 7;
/** Before 5h the night is not over yet: the Início asks nothing about it. */
export const SLEEP_CHECK_IN_FROM_HOUR = 5;

/** Whole minutes from 0 to SLEEP_MAX_MINUTES, in steps of half an hour. */
export function isSleepMinutes(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= SLEEP_MAX_MINUTES &&
    value % SLEEP_STEP_MINUTES === 0
  );
}

export const SLEEP_QUALITY_LABELS: Record<SleepLevel, string> = {
  1: "Muito mal",
  2: "Mal",
  3: "Mais ou menos",
  4: "Bem",
  5: "Muito bem",
};

export const SLEEP_QUALITY_PHRASES: Record<SleepLevel, string> = {
  1: "Dormiu muito mal",
  2: "Dormiu mal",
  3: "Dormiu mais ou menos",
  4: "Dormiu bem",
  5: "Dormiu muito bem",
};

export const ENERGY_LABELS: Record<SleepLevel, string> = {
  1: "Muito baixa",
  2: "Baixa",
  3: "Média",
  4: "Alta",
  5: "Muito alta",
};

/** The level closest to an average (1..5). */
export function nearestSleepLevel(average: number): SleepLevel {
  const level = Math.min(5, Math.max(1, Math.round(average)));
  return level as SleepLevel;
}

function hoursAndMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, "0")}`;
}

/** 450 → "7h30", 420 → "7h", 0 → "0h". */
export function formatSleepDuration(minutes: number): string {
  return hoursAndMinutes(Math.max(0, Math.round(minutes)));
}

/** An average, rounded to 5 minutes first: 437 → "7h15". */
export function formatSleepAverage(minutes: number): string {
  return hoursAndMinutes(Math.max(0, Math.round(minutes / 5) * 5));
}

/** An absolute difference: 40 → "40 min", 70 → "1h10", 60 → "1h". */
export function formatSleepDelta(minutes: number): string {
  const value = Math.abs(Math.round(minutes));
  return value < 60 ? `${value} min` : hoursAndMinutes(value);
}

/** "7 horas e 30 minutos", "7 horas", "1 hora", "30 minutos" (aria-valuetext). */
export function sleepDurationSpoken(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  const hoursText = hours === 1 ? "1 hora" : `${hours} horas`;
  const restText = rest === 1 ? "1 minuto" : `${rest} minutos`;
  if (rest === 0) return hoursText;
  if (hours === 0) return restText;
  return `${hoursText} e ${restText}`;
}

/** `current + delta`, kept between 0 and SLEEP_MAX_MINUTES. */
export function stepSleepMinutes(current: number, delta: number): number {
  return Math.min(SLEEP_MAX_MINUTES, Math.max(0, current + delta));
}

export type CheckInStep = "mood" | "sleep";

/**
 * Steps of the Início check-in, each only when missing: before 5h nothing;
 * from 5h the night; from 14h the mood first and then the night.
 */
export function checkInSteps(input: {
  localHour: number;
  moodPending: boolean;
  sleepPending: boolean;
}): CheckInStep[] {
  const steps: CheckInStep[] = [];
  if (input.localHour >= MOOD_CHECK_IN_FROM_HOUR && input.moodPending) {
    steps.push("mood");
  }
  if (input.localHour >= SLEEP_CHECK_IN_FROM_HOUR && input.sleepPending) {
    steps.push("sleep");
  }
  return steps;
}

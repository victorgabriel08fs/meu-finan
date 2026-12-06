import type { MoodLevel } from "@/lib/mood/levels";
import type { WeekMood } from "@/lib/weekly-review/mood";
import type { WeekSleep } from "@/lib/weekly-review/sleep";
import type { MonthAssistantRecap } from "@/server/domain/month-recap-assistant";

/** Test helper: the Assistente's data of October 2026, all parts present. */
export function moodOf(
  recorded: number,
  average: number | null,
  distribution: Partial<Record<MoodLevel, number>> = {},
  elapsed = 31,
): WeekMood {
  return {
    average,
    recorded,
    elapsed,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, ...distribution },
    byDay: [],
  };
}

export function sleepOf(
  recorded: number,
  minutes: number | null,
  elapsed = 31,
): WeekSleep {
  return {
    averageMinutes: minutes,
    averageQuality: minutes === null ? null : 3.6,
    averageEnergy: minutes === null ? null : 2.2,
    recorded,
    elapsed,
    byDay: [],
  };
}

const summary = (count: number) => ({
  count,
  totalCents: count * 3_000,
  lateNights: 0,
  streakDays: 0,
});

export function assistantRecap(
  over: Partial<MonthAssistantRecap> = {},
): MonthAssistantRecap {
  return {
    start: "2026-10-01",
    end: "2026-10-31",
    month: "2026-10",
    previousMonth: "2026-09",
    mood: {
      month: moodOf(18, 3.78, { 2: 2, 3: 6, 4: 8, 5: 2 }),
      previous: moodOf(12, 3.4, { 3: 7, 4: 5 }, 30),
      pattern: null,
    },
    sleep: {
      month: sleepOf(20, 430),
      previous: sleepOf(10, 390, 30),
      pattern: null,
    },
    small: {
      enough: true,
      limitCents: 4_200,
      month: { count: 204, totalCents: 61_240, lateNights: 4, streakDays: 2 },
      previous: summary(31),
      markedImpulse: 3,
      pattern: null,
    },
    habits: {
      done: 42,
      target: 60,
      items: [
        {
          id: "h1",
          name: "Beber água",
          icon: "droplet",
          color: "cat-1",
          done: 18,
          target: 31,
        },
        {
          id: "h2",
          name: "Ler",
          icon: "book",
          color: "cat-2",
          done: 20,
          target: 20,
        },
        {
          id: "h3",
          name: "Correr",
          icon: "dumbbell",
          color: "cat-3",
          done: 4,
          target: 9,
        },
        {
          id: "h4",
          name: "Alongar",
          icon: "heart",
          color: "cat-4",
          done: 0,
          target: 4,
        },
      ],
    },
    goals: {
      stepsDone: 6,
      completed: [
        {
          id: "g1",
          name: "Curso de inglês",
          area: "studies",
          completedOn: "2026-10-12",
        },
      ],
    },
    ...over,
  };
}

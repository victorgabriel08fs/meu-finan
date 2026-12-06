// Patterns of sleep and energy with the mood and the spending (Assistente,
// flag `assistente_pessoal`): reads the person's own nights, moods and paid
// expenses over MOOD_INSIGHT_DAYS, then hands them to the pure engine. Read
// only; scoped by ctx.userId.
import { addDays, iso, type SleepPattern, sleepPatterns } from "@/lib/finance";
import { MOOD_INSIGHT_DAYS } from "@/lib/mood/levels";
import type { UserContext } from "./context";
import { listMoodEntries } from "./mood";
import { paidExpensesByDay } from "./reports";
import { listSleepEntries } from "./sleep";

export type SleepPatterns = {
  from: string;
  to: string;
  /** Nights recorded within the window. */
  nights: number;
  patterns: SleepPattern[];
};

export async function sleepPatternsOf(
  ctx: UserContext,
): Promise<SleepPatterns> {
  return sleepPatternsBetween(
    ctx,
    iso(addDays(ctx.today, -(MOOD_INSIGHT_DAYS - 1))),
    ctx.todayIso,
  );
}

/** The patterns of the window [from, to] (a month that is over ends it earlier). */
export async function sleepPatternsBetween(
  ctx: UserContext,
  from: string,
  to: string,
): Promise<SleepPatterns> {
  const [nights, moods, spent] = await Promise.all([
    listSleepEntries(ctx, { from, to }),
    listMoodEntries(ctx, { from, to }),
    paidExpensesByDay(ctx, from, to),
  ]);
  if (nights.length === 0) return { from, to, nights: 0, patterns: [] };
  return {
    from,
    to,
    nights: nights.length,
    patterns: sleepPatterns({
      from,
      to,
      sleep: nights.map((night) => ({
        date: night.day,
        minutes: night.minutes,
        quality: night.quality,
        energy: night.energy,
      })),
      moods: moods.map((mood) => ({ date: mood.day, level: mood.level })),
      spentByDay: spent,
    }),
  };
}

import { MOOD_LEVELS, type MoodLevel } from "@/lib/mood/levels";
import { elapsedDays, type WeekRange } from "./week";

export type WeekMood = {
  /** Mean of the week's levels; null without any. */
  average: number | null;
  /** Days of the week with a mood. */
  recorded: number;
  /** Days of the week lived so far (7 in a past week). */
  elapsed: number;
  distribution: Record<MoodLevel, number>;
  /** Each day of the week, Monday first. */
  byDay: (MoodLevel | null)[];
};

/** The mood of a week; entries outside it are ignored. */
export function weekMood(
  entries: readonly { day: string; level: MoodLevel }[],
  range: WeekRange,
  todayIso: string,
): WeekMood {
  const byDate = new Map<string, MoodLevel>();
  for (const entry of entries) {
    if (entry.day >= range.start && entry.day <= range.end) {
      byDate.set(entry.day, entry.level);
    }
  }
  const distribution = Object.fromEntries(
    MOOD_LEVELS.map((level) => [level, 0]),
  ) as Record<MoodLevel, number>;
  let sum = 0;
  for (const level of byDate.values()) {
    distribution[level] += 1;
    sum += level;
  }
  return {
    average: byDate.size > 0 ? sum / byDate.size : null,
    recorded: byDate.size,
    elapsed: elapsedDays(range, todayIso),
    distribution,
    byDay: range.days.map((day) => byDate.get(day) ?? null),
  };
}

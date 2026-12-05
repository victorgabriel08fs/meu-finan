import { elapsedDays, type WeekRange } from "./week";

export type WeekSleep = {
  /** Mean minutes slept per recorded night; null without any. */
  averageMinutes: number | null;
  /** Mean quality (1..5); null without any. */
  averageQuality: number | null;
  /** Mean energy (1..5); null without any. */
  averageEnergy: number | null;
  /** Nights of the week with an entry. */
  recorded: number;
  /** Days of the week lived so far (7 in a past week). */
  elapsed: number;
  /** Minutes slept each day of the week, Monday first. */
  byDay: (number | null)[];
};

/** The sleep of a week; entries outside it are ignored. */
export function weekSleep(
  entries: readonly {
    day: string;
    minutes: number;
    quality: number;
    energy: number;
  }[],
  range: WeekRange,
  todayIso: string,
): WeekSleep {
  const byDate = new Map<
    string,
    { minutes: number; quality: number; energy: number }
  >();
  for (const entry of entries) {
    if (entry.day >= range.start && entry.day <= range.end) {
      byDate.set(entry.day, entry);
    }
  }
  let minutes = 0;
  let quality = 0;
  let energy = 0;
  for (const entry of byDate.values()) {
    minutes += entry.minutes;
    quality += entry.quality;
    energy += entry.energy;
  }
  const count = byDate.size;
  return {
    averageMinutes: count > 0 ? minutes / count : null,
    averageQuality: count > 0 ? quality / count : null,
    averageEnergy: count > 0 ? energy / count : null,
    recorded: count,
    elapsed: elapsedDays(range, todayIso),
    byDay: range.days.map((day) => byDate.get(day)?.minutes ?? null),
  };
}

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, iso, parse } from "@/lib/finance/dates";
import { habitMood, pickHabitMoodHighlight } from "./mood-cross";
import type { HabitFrequency } from "./rules";

const TODAY = "2026-10-14";
const day = (offset: number) => iso(addDays(parse(TODAY), offset));
const daily: HabitFrequency = { kind: "daily" };

function run(
  withLevels: number[],
  withoutLevels: number[],
  frequency: HabitFrequency = daily,
) {
  const checks = withLevels.map((_, i) => day(-i));
  const moods = [
    ...withLevels.map((level, i) => ({ date: day(-i), level })),
    ...withoutLevels.map((level, i) => ({
      date: day(-withLevels.length - i),
      level,
    })),
  ];
  return habitMood({
    frequency,
    effectiveStart: day(-89),
    checks,
    moods,
    from: day(-89),
    to: TODAY,
  });
}

describe("habitMood", () => {
  it("needs 5 days in each group", () => {
    const result = run([5, 5, 5, 5], [2, 2, 2, 2, 2, 2]);
    expect(result.verdict).toBe("insufficient");
    expect(result.missingWith).toBe(1);
    expect(result.missingWithout).toBe(0);
  });

  it("finds a higher, lower or similar mood around 0.3", () => {
    expect(run([4, 4, 4, 4, 4], [3, 3, 3, 3, 3]).verdict).toBe("higher_with");
    expect(run([3, 3, 3, 3, 3], [4, 4, 4, 4, 4]).verdict).toBe("lower_with");
    // 4.0 × 3.8: 0.2 apart.
    expect(run([4, 4, 4, 4, 4], [4, 4, 4, 4, 3]).verdict).toBe("similar");
  });

  it("leaves days that are not planned out of 'without'", () => {
    const result = habitMood({
      frequency: { kind: "weekdays", days: [1] },
      effectiveStart: day(-89),
      checks: [],
      // Tuesday 13 and Wednesday 14: not Mondays.
      moods: [
        { date: day(-1), level: 1 },
        { date: day(0), level: 1 },
      ],
      from: day(-89),
      to: TODAY,
    });
    expect(result.without.days).toBe(0);
  });

  it("keeps averages within 1..5 and flips sign with the groups", () => {
    const levels = fc.array(fc.integer({ min: 1, max: 5 }), {
      minLength: 5,
      maxLength: 20,
    });
    fc.assert(
      fc.property(levels, levels, (a, b) => {
        const ab = run(a, b);
        const ba = run(b, a);
        for (const avg of [ab.with.average, ab.without.average]) {
          expect(avg).not.toBeNull();
          expect(avg).toBeGreaterThanOrEqual(1);
          expect(avg).toBeLessThanOrEqual(5);
        }
        expect(ab.difference).toBeCloseTo(-(ba.difference ?? 0));
      }),
    );
  });

  it("picks the habit with the biggest difference", () => {
    const small = { id: "a", mood: run([4, 4, 4, 4, 4], [3, 3, 3, 3, 3]) };
    const big = { id: "b", mood: run([2, 2, 2, 2, 2], [4, 4, 4, 4, 4]) };
    const none = { id: "c", mood: run([4], [4]) };
    expect(pickHabitMoodHighlight([small, big, none])?.id).toBe("b");
    expect(pickHabitMoodHighlight([none])).toBeNull();
  });
});

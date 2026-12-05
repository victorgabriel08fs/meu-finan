import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, iso, parse } from "./dates";
import {
  SLEEP_PATTERN_MAX,
  type SleepDay,
  sleepPatterns,
} from "./sleep-patterns";

const FROM = "2026-09-01";
const TO = "2026-11-29";

function day(offset: number): string {
  return iso(addDays(parse(FROM), offset));
}

type Night = SleepDay & { mood?: number; spent?: number };

function input(nights: Night[]) {
  return {
    from: FROM,
    to: TO,
    sleep: nights.map(({ date, minutes, quality, energy }) => ({
      date,
      minutes,
      quality,
      energy,
    })),
    moods: nights.flatMap((n) =>
      n.mood === undefined ? [] : [{ date: n.date, level: n.mood }],
    ),
    spentByDay: new Map(
      nights.flatMap((n): [string, number][] =>
        n.spent === undefined ? [] : [[n.date, n.spent]],
      ),
    ),
  };
}

/** 8 short bad nights (low mood, spending more) and 8 long good ones. */
function clear(): Night[] {
  const nights: Night[] = [];
  for (let i = 0; i < 8; i += 1) {
    nights.push({
      date: day(i * 2),
      minutes: 300,
      quality: 1,
      energy: 1,
      mood: 2,
      spent: 15000 + i * 100,
    });
    nights.push({
      date: day(i * 2 + 1),
      minutes: 480,
      quality: 5,
      energy: 5,
      mood: 4,
      spent: 8000 + i * 100,
    });
  }
  return nights;
}

describe("sleepPatterns", () => {
  it("finds the four patterns with clear data", () => {
    const ids = sleepPatterns(input(clear())).map((p) => p.id);
    expect(ids.sort()).toEqual([
      "energy:spending",
      "quality:mood",
      "short_sleep:mood",
      "short_sleep:spending",
    ]);
  });

  it("says the direction of each pattern", () => {
    const patterns = sleepPatterns(input(clear()));
    const mood = patterns.find((p) => p.kind === "short_sleep_mood");
    expect(mood?.direction).toBe("lower");
    const spending = patterns.find((p) => p.kind === "short_sleep_spending");
    expect(spending?.direction).toBe("more_on_low");
    // Mirrored: the long nights spend more.
    const mirrored = clear().map((n) => ({
      ...n,
      spent: n.minutes < 360 ? 8000 : 15000,
      mood: n.minutes < 360 ? 4 : 2,
    }));
    const other = sleepPatterns(input(mirrored));
    expect(
      other.find((p) => p.kind === "short_sleep_spending")?.direction,
    ).toBe("more_on_high");
    expect(other.find((p) => p.kind === "short_sleep_mood")?.direction).toBe(
      "higher",
    );
  });

  it("needs 5 days per group", () => {
    expect(sleepPatterns(input(clear().slice(0, 8)))).toEqual([]);
  });

  it("does not let a single atypical day create a pattern", () => {
    const nights: Night[] = [];
    for (let i = 0; i < 8; i += 1) {
      nights.push({
        date: day(i * 2),
        minutes: 300,
        quality: 3,
        energy: 3,
        spent: 5000,
      });
      nights.push({
        date: day(i * 2 + 1),
        minutes: 480,
        quality: 3,
        energy: 3,
        spent: 5000,
      });
    }
    nights[0] = { ...(nights[0] as Night), spent: 500000 };
    expect(
      sleepPatterns(input(nights)).filter(
        (p) => p.kind === "short_sleep_spending",
      ),
    ).toEqual([]);
  });

  it("leaves nights of 6h to 6h59 out of both groups", () => {
    const nights = clear().map((n) =>
      n.minutes >= 420 ? { ...n, minutes: 390 } : n,
    );
    const ids = sleepPatterns(input(nights)).map((p) => p.id);
    expect(ids).not.toContain("short_sleep:mood");
    expect(ids).not.toContain("short_sleep:spending");
  });

  it("compares the mood only on days with both records", () => {
    const nights = clear().map((n) =>
      n.minutes < 360 ? { ...n, mood: undefined } : n,
    );
    const ids = sleepPatterns(input(nights)).map((p) => p.id);
    expect(ids).not.toContain("short_sleep:mood");
    expect(ids).not.toContain("quality:mood");
  });

  it("validates its input", () => {
    const base = clear();
    const bad = (nights: Night[]) => () => sleepPatterns(input(nights));
    expect(bad([{ ...(base[0] as Night), minutes: 1441 }])).toThrow(RangeError);
    expect(bad([{ ...(base[0] as Night), quality: 0 }])).toThrow(RangeError);
    expect(bad([base[0] as Night, base[0] as Night])).toThrow(RangeError);
    expect(bad([{ ...(base[0] as Night), spent: -1 }])).toThrow(RangeError);
  });

  it("does not depend on the order of the input, never exceeds the max, ids unique", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            minutes: fc.integer({ min: 0, max: 32 }).map((h) => h * 30),
            quality: fc.integer({ min: 1, max: 5 }),
            energy: fc.integer({ min: 1, max: 5 }),
            mood: fc.integer({ min: 1, max: 5 }),
            spent: fc.integer({ min: 0, max: 50000 }),
          }),
          { maxLength: 60 },
        ),
        (rows) => {
          const nights = rows.map((row, i) => ({ date: day(i), ...row }));
          const result = sleepPatterns(input(nights));
          expect(result.length).toBeLessThanOrEqual(SLEEP_PATTERN_MAX);
          expect(new Set(result.map((p) => p.id)).size).toBe(result.length);
          expect(sleepPatterns(input([...nights].reverse()))).toEqual(result);
        },
      ),
      { numRuns: 60 },
    );
  });
});

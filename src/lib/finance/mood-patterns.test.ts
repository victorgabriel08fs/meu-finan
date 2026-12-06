import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, iso, parse } from "./dates";
import {
  comparedMoney,
  comparedSeries,
  leaveOneOutDiff,
  type MoodPattern,
  type MoodPatternsInput,
  meanGap,
  moodPatterns,
  PATTERN_CATEGORY_MAX,
  PATTERN_MAX,
  windowMiddle,
} from "./mood-patterns";

const TO = "2026-10-14";
const FROM = iso(addDays(parse(TO), -89));
const day = (offset: number) => iso(addDays(parse(TO), -offset));

function input(partial: Partial<MoodPatternsInput>): MoodPatternsInput {
  return {
    from: FROM,
    to: TO,
    moods: [],
    spentByDay: new Map(),
    spentByCategoryDay: new Map(),
    incomeByDay: new Map(),
    ...partial,
  };
}

/** 10 bad days (0..9 back) and 10 good days (10..19 back). */
const moods = [
  ...Array.from({ length: 10 }, (_, i) => ({ date: day(i), level: 2 })),
  ...Array.from({ length: 10 }, (_, i) => ({ date: day(10 + i), level: 4 })),
];

const kinds = (patterns: MoodPattern[]) => patterns.map((p) => p.id);

describe("meanGap and leaveOneOutDiff", () => {
  it("matches brute force", () => {
    const group = fc.array(fc.integer({ min: 0, max: 10_000 }), {
      minLength: 2,
      maxLength: 12,
    });
    fc.assert(
      fc.property(group, group, (a, b) => {
        const gap = meanGap(a, b);
        const sign = Math.sign(gap);
        let worst = gap;
        const mean = (xs: number[]) =>
          xs.reduce((s, x) => s + x, 0) / xs.length;
        for (let i = 0; i < a.length; i += 1) {
          const d = mean(a.filter((_, j) => j !== i)) - mean(b);
          if (sign * d < sign * worst) worst = d;
        }
        for (let i = 0; i < b.length; i += 1) {
          const d = mean(a) - mean(b.filter((_, j) => j !== i));
          if (sign * d < sign * worst) worst = d;
        }
        expect(leaveOneOutDiff(a, b)).toBeCloseTo(sign === 0 ? 0 : worst, 6);
      }),
    );
  });
});

describe("moodPatterns, spending", () => {
  it("finds more spending on bad days", () => {
    const spent = new Map(
      moods.map((m) => [m.date, m.level === 2 ? 15_000 : 10_000]),
    );
    const [pattern] = moodPatterns(input({ moods, spentByDay: spent }));
    expect(pattern).toMatchObject({
      id: "spending",
      direction: "more_on_low",
      lowAverageCents: 15_000,
      highAverageCents: 10_000,
    });
  });

  it("ignores a difference that one atypical day creates", () => {
    const spent = new Map(moods.map((m) => [m.date, 10_000]));
    spent.set(day(0), 200_000);
    expect(kinds(moodPatterns(input({ moods, spentByDay: spent })))).toEqual(
      [],
    );
  });

  it("stays quiet below the thresholds", () => {
    // 10% more.
    const ratio = new Map(
      moods.map((m) => [m.date, m.level === 2 ? 11_000 : 10_000]),
    );
    expect(moodPatterns(input({ moods, spentByDay: ratio }))).toEqual([]);
    // 50% more but only R$ 5 a day.
    const small = new Map(
      moods.map((m) => [m.date, m.level === 2 ? 1500 : 1000]),
    );
    expect(moodPatterns(input({ moods, spentByDay: small }))).toEqual([]);
    // 4 good days only.
    const few = moods.slice(0, 14);
    const spent = new Map(
      few.map((m) => [m.date, m.level === 2 ? 20_000 : 1000]),
    );
    expect(moodPatterns(input({ moods: few, spentByDay: spent }))).toEqual([]);
  });
});

describe("moodPatterns, categories", () => {
  it("finds a category on bad days, ratio null when good days spend 0", () => {
    const restaurants = new Map(
      moods.filter((m) => m.level === 2).map((m) => [m.date, 4000]),
    );
    const [pattern] = moodPatterns(
      input({ moods, spentByCategoryDay: new Map([["r", restaurants]]) }),
    );
    expect(pattern).toMatchObject({
      id: "category:r",
      direction: "more_on_low",
      ratio: null,
    });
  });

  it("needs 3 active days and R$ 50 in the window", () => {
    const twoDays = new Map([
      [day(0), 30_000],
      [day(1), 30_000],
    ]);
    expect(
      moodPatterns(
        input({ moods, spentByCategoryDay: new Map([["r", twoDays]]) }),
      ),
    ).toEqual([]);
    const tiny = new Map(
      moods.filter((m) => m.level === 2).map((m) => [m.date, 450]),
    );
    expect(
      moodPatterns(
        input({ moods, spentByCategoryDay: new Map([["r", tiny]]) }),
      ),
    ).toEqual([]);
  });

  it("returns at most 3 categories and 8 patterns", () => {
    const byCategory = new Map(
      Array.from({ length: 6 }, (_, i) => [
        `c${i}`,
        new Map(
          moods
            .filter((m) => m.level === 2)
            .map((m) => [m.date, 2000 + i * 500]),
        ),
      ]),
    );
    const result = moodPatterns(
      input({ moods, spentByCategoryDay: byCategory }),
    );
    expect(result.filter((p) => p.kind === "category_mood")).toHaveLength(
      PATTERN_CATEGORY_MAX,
    );
    expect(result.length).toBeLessThanOrEqual(PATTERN_MAX);
  });
});

describe("moodPatterns, income", () => {
  it("finds a higher mood on income days and the 2 after", () => {
    // Income on days 0 and 30 back; moods 5 around them, 3 elsewhere.
    const income = new Map([
      [day(2), 500_000],
      [day(32), 500_000],
    ]);
    const covered = new Set([
      day(2),
      day(1),
      day(0),
      day(32),
      day(31),
      day(30),
    ]);
    const levels = Array.from({ length: 60 }, (_, i) => ({
      date: day(i),
      level: covered.has(day(i)) ? 5 : 3,
    }));
    const result = moodPatterns(input({ moods: levels, incomeByDay: income }));
    expect(result.find((p) => p.id === "income:days")).toMatchObject({
      direction: "higher",
      withAverage: 5,
      withoutAverage: 3,
    });
  });

  it("needs 2 income days of at least R$ 100", () => {
    const income = new Map([
      [day(2), 500_000],
      [day(32), 9_999],
    ]);
    const result = moodPatterns(input({ moods, incomeByDay: income }));
    expect(result.some((p) => p.kind === "income_days_mood")).toBe(false);
  });
});

describe("moodPatterns, weekdays", () => {
  it("finds a lower mood on Mondays when both halves agree", () => {
    const levels = Array.from({ length: 90 }, (_, i) => {
      const date = day(i);
      const monday = new Date(`${date}T00:00Z`).getUTCDay() === 1;
      return { date, level: monday ? 2 : 4 };
    });
    const result = moodPatterns(input({ moods: levels }));
    expect(result.filter((p) => p.kind === "weekday_mood")).toEqual([
      expect.objectContaining({ id: "weekday:1", direction: "lower" }),
    ]);
  });

  it("stays quiet when only one half shows it", () => {
    const levels = Array.from({ length: 90 }, (_, i) => {
      const date = day(i);
      const monday = new Date(`${date}T00:00Z`).getUTCDay() === 1;
      return { date, level: monday && i < 45 ? 1 : 4 };
    });
    const result = moodPatterns(input({ moods: levels }));
    expect(result.some((p) => p.kind === "weekday_mood")).toBe(false);
  });
});

describe("moodPatterns, properties", () => {
  const scenario = fc
    .array(
      fc.record({
        level: fc.integer({ min: 1, max: 5 }),
        spent: fc.integer({ min: 0, max: 50_000 }),
        income: fc.integer({ min: 0, max: 300_000 }),
      }),
      { maxLength: 90 },
    )
    .map((days) => ({
      moods: days.map((d, i) => ({ date: day(i), level: d.level })),
      spentByDay: new Map(days.map((d, i) => [day(i), d.spent])),
      incomeByDay: new Map(days.map((d, i) => [day(i), d.income])),
      spentByCategoryDay: new Map([
        ["a", new Map(days.map((d, i) => [day(i), Math.floor(d.spent / 2)]))],
      ]),
    }));

  it("never throws, sorts by score and is independent of order", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const result = moodPatterns(input(s));
        for (let i = 1; i < result.length; i += 1) {
          expect(result[i - 1].score).toBeGreaterThanOrEqual(result[i].score);
        }
        const reversed = moodPatterns(
          input({
            ...s,
            moods: [...s.moods].reverse(),
            spentByDay: new Map([...s.spentByDay].reverse()),
          }),
        );
        expect(reversed).toEqual(result);
      }),
    );
  });

  it("finds nothing about money when every mood is the same", () => {
    fc.assert(
      fc.property(scenario, fc.integer({ min: 1, max: 5 }), (s, level) => {
        const same = s.moods.map((m) => ({ ...m, level }));
        const result = moodPatterns(input({ ...s, moods: same }));
        expect(result).toEqual([]);
      }),
    );
  });

  it("finds nothing about income without income", () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const result = moodPatterns(input({ ...s, incomeByDay: new Map() }));
        expect(result.some((p) => p.id.startsWith("income:"))).toBe(false);
      }),
    );
  });

  it("keeps the spending pattern when every amount grows", () => {
    fc.assert(
      fc.property(scenario, fc.integer({ min: 1, max: 5 }), (s, k) => {
        const before = moodPatterns(input(s)).some((p) => p.id === "spending");
        const scaled = new Map(
          [...s.spentByDay].map(([d, c]) => [d, c * k] as const),
        );
        const after = moodPatterns(input({ ...s, spentByDay: scaled })).some(
          (p) => p.id === "spending",
        );
        if (before) expect(after).toBe(true);
      }),
    );
  });
});

describe("moodPatterns, validation", () => {
  it("refuses levels out of range, repeated dates and negative cents", () => {
    expect(() =>
      moodPatterns(input({ moods: [{ date: TO, level: 6 }] })),
    ).toThrow(RangeError);
    expect(() =>
      moodPatterns(
        input({
          moods: [
            { date: TO, level: 3 },
            { date: TO, level: 4 },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      moodPatterns(input({ spentByDay: new Map([[TO, -1]]) })),
    ).toThrow(RangeError);
  });
});

describe("comparedSeries", () => {
  it("keeps the averages unrounded; comparedMoney rounds them to cents", () => {
    const low = [3, 3, 4, 3, 3, 4];
    const high = [1, 1, 2, 1, 1, 1];
    const thresholds = { ratio: 0.5, diff: 0.75 };
    const series = comparedSeries(low, high, thresholds);
    expect(series).toMatchObject({
      direction: "more_on_low",
      lowAverage: 20 / 6,
      highAverage: 7 / 6,
      lowDays: 6,
      highDays: 6,
    });
    expect(comparedMoney(low, high, thresholds)).toMatchObject({
      lowAverageCents: 3,
      highAverageCents: 1,
      ratio: series?.ratio,
      score: series?.score,
    });
  });

  it("splits the window in two halves", () => {
    expect(windowMiddle("2026-07-08", "2026-10-05")).toBe("2026-08-21");
  });
});

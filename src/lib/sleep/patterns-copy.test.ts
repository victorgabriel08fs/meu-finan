import { describe, expect, it } from "vitest";
import type { SleepPattern } from "@/lib/finance/sleep-patterns";
import { sleepPatternText } from "./patterns-copy";

const money = (cents: number) => `R$ ${Math.round(cents / 100)}`;

const moneyData = {
  lowAverageCents: 14200,
  highAverageCents: 10500,
  ratio: 0.35,
  lowDays: 8,
  highDays: 8,
  score: 1,
};
const moodData = { withAverage: 2.9, withoutAverage: 3.8, score: 1 };

const patterns: SleepPattern[] = [
  {
    id: "short_sleep:mood",
    kind: "short_sleep_mood",
    shortDays: 6,
    enoughDays: 9,
    direction: "lower",
    ...moodData,
  },
  {
    id: "short_sleep:mood",
    kind: "short_sleep_mood",
    shortDays: 6,
    enoughDays: 9,
    direction: "higher",
    ...moodData,
  },
  {
    id: "short_sleep:spending",
    kind: "short_sleep_spending",
    direction: "more_on_low",
    ...moneyData,
  },
  {
    id: "short_sleep:spending",
    kind: "short_sleep_spending",
    direction: "more_on_high",
    ...moneyData,
    lowAverageCents: 10500,
    highAverageCents: 14200,
  },
  {
    id: "quality:mood",
    kind: "sleep_quality_mood",
    badNights: 6,
    goodNights: 9,
    direction: "lower",
    ...moodData,
  },
  {
    id: "quality:mood",
    kind: "sleep_quality_mood",
    badNights: 6,
    goodNights: 9,
    direction: "higher",
    ...moodData,
  },
  {
    id: "energy:spending",
    kind: "energy_spending",
    direction: "more_on_low",
    ...moneyData,
  },
  {
    id: "energy:spending",
    kind: "energy_spending",
    direction: "more_on_high",
    ...moneyData,
    lowAverageCents: 10500,
    highAverageCents: 14200,
  },
];

describe("sleepPatternText", () => {
  it("says each pattern cautiously", () => {
    expect(patterns.map((p) => sleepPatternText(p, money))).toEqual([
      "Depois de noites com menos de 6h de sono, seu humor costuma ficar mais baixo: 2,9, contra 3,8 depois de noites de 7h ou mais.",
      "Depois de noites com menos de 6h de sono, seu humor costuma ficar mais alto: 2,9, contra 3,8 depois de noites de 7h ou mais.",
      "Depois de noites com menos de 6h, você parece gastar 35% mais: R$ 142 por dia, contra R$ 105 depois de noites de 7h ou mais.",
      "Depois de noites de 7h ou mais, você parece gastar 35% mais: R$ 142 por dia, contra R$ 105 depois de noites com menos de 6h.",
      "Depois de noites mal dormidas, seu humor costuma ficar mais baixo: 2,9, contra 3,8 depois de noites bem dormidas.",
      "Depois de noites mal dormidas, seu humor costuma ficar mais alto: 2,9, contra 3,8 depois de noites bem dormidas.",
      "Nos dias de energia baixa, você parece gastar 35% mais: R$ 142 por dia, contra R$ 105 nos dias de energia alta.",
      "Nos dias de energia alta, você parece gastar 35% mais: R$ 142 por dia, contra R$ 105 nos dias de energia baixa.",
    ]);
  });

  it("never states a cause", () => {
    for (const p of patterns) {
      expect(sleepPatternText(p, money)).not.toMatch(/porque|causa|faz você/i);
    }
  });

  it("drops the percentage when it would alarm and says almost nothing for zero", () => {
    const base = patterns[2] as SleepPattern;
    expect(
      sleepPatternText({ ...base, ratio: 2.5 } as SleepPattern, money),
    ).toBe(
      "Depois de noites com menos de 6h, você parece gastar mais: R$ 142 por dia, contra R$ 105 depois de noites de 7h ou mais.",
    );
    expect(
      sleepPatternText(
        { ...base, ratio: null, highAverageCents: 0 } as SleepPattern,
        money,
      ),
    ).toBe(
      "Depois de noites com menos de 6h, você parece gastar mais: R$ 142 por dia; depois de noites de 7h ou mais, quase nada.",
    );
  });
});

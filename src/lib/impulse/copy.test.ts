import { describe, expect, it } from "vitest";
import type { ImpulsePattern } from "@/lib/finance/impulse-patterns";
import {
  formatCountAverage,
  patternWindowUntil,
} from "@/lib/mood/patterns-copy";
import {
  type ImpulsePatternView,
  impulseLimitNote,
  impulseMarkedSummary,
  impulsePatternText,
} from "./copy";

const text = (pattern: ImpulsePatternView) =>
  impulsePatternText(pattern, (cents) => `R$ ${cents / 100}`);

const counts = {
  score: 1,
  ratio: 1.3,
  lowDays: 8,
  highDays: 9,
} as const;

const PATTERNS: ImpulsePatternView[] = [
  {
    id: "late_night",
    kind: "late_night",
    score: 1,
    nights: 9,
    count: 12,
    totalCents: 31_200,
  },
  { id: "streaks", kind: "streaks", score: 1, days: 5 },
  {
    id: "category:x",
    kind: "category_timing",
    score: 1,
    categoryId: "x",
    matching: 8,
    small: 11,
    categoryName: "Delivery",
  },
  {
    id: "mood:small",
    kind: "mood_small",
    direction: "more_on_low",
    lowAverage: 3.24,
    highAverage: 1.4,
    ...counts,
  },
  {
    id: "energy:small",
    kind: "energy_small",
    direction: "more_on_high",
    lowAverage: 0,
    highAverage: 2.1,
    ...counts,
  },
  {
    id: "weekday:5",
    kind: "weekday_small",
    score: 1,
    weekday: 5,
    average: 2.8,
    restAverage: 1.1,
    days: 12,
  },
];

describe("impulsePatternText", () => {
  it("says each pattern cautiously", () => {
    expect(PATTERNS.map(text)).toEqual([
      "Você costuma fazer gastos pequenos tarde da noite: em 9 noites dos últimos 90 dias, depois das 22h. Somaram R$ 312.",
      "Às vezes os gastos pequenos vêm em sequência: em 5 dias dos últimos 90, foram 3 ou mais em menos de 2 horas.",
      "Em Delivery, os gastos pequenos costumam ser tarde da noite ou em sequência: 8 de 11.",
      "Nos dias de humor baixo, você parece fazer mais gastos pequenos: 3,2 por dia, contra 1,4 nos dias de humor bom.",
      "Nos dias de energia alta, você parece fazer mais gastos pequenos: 2,1 por dia; nos dias de energia baixa, quase nenhum.",
      "Às sextas, você costuma fazer mais gastos pequenos: 2,8 por dia, contra 1,1 nos outros dias.",
    ]);
  });

  it("never judges nor names a cause", () => {
    const forbidden =
      /impuls|porque|causa|faz você|culpa|exager|descontrol|deveria|evite|fora do padrão/i;
    for (const pattern of PATTERNS) {
      expect(text(pattern)).not.toMatch(forbidden);
    }
  });

  it("says “quase nenhum” on the weekday's other days", () => {
    const pattern = PATTERNS[5] as Extract<
      ImpulsePattern,
      { kind: "weekday_small" }
    >;
    expect(text({ ...pattern, restAverage: 0.02 })).toBe(
      "Às sextas, você costuma fazer mais gastos pequenos: 2,8 por dia; nos outros dias, quase nenhum.",
    );
  });
});

describe("the other texts", () => {
  it("formats averages with one decimal", () => {
    expect(formatCountAverage(1.44)).toBe("1,4");
    expect(formatCountAverage(3)).toBe("3");
    expect(formatCountAverage(0.75)).toBe("0,8");
  });

  it("counts the marks and shows the limit as money", () => {
    expect(impulseMarkedSummary(1)).toBe(
      "Você marcou 1 gasto como impulso nos últimos 90 dias.",
    );
    expect(impulseMarkedSummary(4)).toBe(
      "Você marcou 4 gastos como impulso nos últimos 90 dias.",
    );
    expect(impulseLimitNote(4200)).toEqual([
      "Gasto pequeno aqui é de até ",
      { money: 4200 },
      ", calculado pelos seus próprios gastos.",
    ]);
  });
});

describe("impulse sentences with a window", () => {
  const until = patternWindowUntil("31 de outubro");
  const [late, streaks] = PATTERNS as [ImpulsePatternView, ImpulsePatternView];

  it("keeps the last 90 days by default, byte by byte", () => {
    expect(text(late)).toBe(
      "Você costuma fazer gastos pequenos tarde da noite: em 9 noites dos últimos 90 dias, depois das 22h. Somaram R$ 312.",
    );
    expect(text(streaks)).toBe(
      "Às vezes os gastos pequenos vêm em sequência: em 5 dias dos últimos 90, foram 3 ou mais em menos de 2 horas.",
    );
  });

  it("cites the window of a month that is over", () => {
    expect(impulsePatternText(late, (c) => `R$ ${c / 100}`, until)).toBe(
      "Você costuma fazer gastos pequenos tarde da noite: em 9 noites dos 90 dias até 31 de outubro, depois das 22h. Somaram R$ 312.",
    );
    expect(impulsePatternText(streaks, (c) => `R$ ${c / 100}`, until)).toBe(
      "Às vezes os gastos pequenos vêm em sequência: em 5 dias dos 90 dias até 31 de outubro, foram 3 ou mais em menos de 2 horas.",
    );
  });
});

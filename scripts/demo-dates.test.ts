import { describe, expect, it } from "vitest";
import { condominioDate, condominioMonth, journalDemoDays } from "./demo-dates";

describe("Condomínio do demo", () => {
  it("é o próximo sábado, nunca hoje", () => {
    // 2026-12-05 is a Saturday: the next one is a week ahead.
    expect(condominioDate({ year: 2026, month: 12, day: 3 })).toEqual({
      year: 2026,
      month: 12,
      day: 5,
    });
    expect(condominioDate({ year: 2026, month: 12, day: 5 })).toEqual({
      year: 2026,
      month: 12,
      day: 12,
    });
  });

  it("no fim do mês cai no mês seguinte", () => {
    expect(condominioMonth({ year: 2026, month: 12, day: 3 })).toBe("2026-12");
    expect(condominioMonth({ year: 2026, month: 12, day: 31 })).toBe("2027-01");
  });
});

describe("Diário do demo", () => {
  it("usa os mesmos dias das notas de humor, atravessando mês e ano", () => {
    expect(journalDemoDays({ year: 2026, month: 12, day: 3 })).toEqual({
      yesterday: "2026-12-02",
      meeting: "2026-11-30",
      walk: "2026-11-23",
      badNight: "2026-11-14",
    });
    expect(journalDemoDays({ year: 2027, month: 1, day: 2 })).toEqual({
      yesterday: "2027-01-01",
      meeting: "2026-12-30",
      walk: "2026-12-23",
      badNight: "2026-12-14",
    });
  });
});

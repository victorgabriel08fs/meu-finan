import { describe, expect, it } from "vitest";
import { assistantCountRows, NO_ASSISTANT_COUNTS } from "./consent-counts";

describe("assistantCountRows", () => {
  it("says each count with singular, plural and none", () => {
    const rows = assistantCountRows({
      moodDays: 32,
      habits: 4,
      personalGoals: 1,
      journalPages: 1,
      weeklyFocus: 3,
    });
    expect(rows.map((row) => [row.label, row.text])).toEqual([
      ["Humor", "32 dias"],
      ["Hábitos", "4 hábitos"],
      ["Metas pessoais", "1 meta pessoal"],
      ["Diário", "1 página"],
      ["Foco da semana", "3 semanas"],
    ]);
  });

  it("says none for zero", () => {
    expect(
      assistantCountRows(NO_ASSISTANT_COUNTS).map((row) => row.text),
    ).toEqual([
      "Nenhum",
      "Nenhum",
      "Nenhuma",
      "Nenhuma página",
      "Nenhuma semana",
    ]);
  });
});

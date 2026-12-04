import { describe, expect, it } from "vitest";
import {
  counterLabel,
  journalDayTitle,
  monthHeading,
  pageDeletedLabel,
  promptQuestion,
  savedAtLabel,
  searchResultsLabel,
  wordsLabel,
} from "./labels";

describe("journal labels", () => {
  it("asks about today or about a day gone by", () => {
    expect(promptQuestion("grateful", true)).toBe(
      "Pelo que você agradece hoje?",
    );
    expect(promptQuestion("went_well", false)).toBe(
      "O que deu certo nesse dia?",
    );
  });

  it("counts words, results and characters in pt-BR", () => {
    expect(wordsLabel(0)).toBe("Nenhuma palavra");
    expect(wordsLabel(1)).toBe("1 palavra");
    expect(wordsLabel(1204)).toBe("1.204 palavras");
    expect(searchResultsLabel(1, false)).toBe("1 entrada");
    expect(searchResultsLabel(50, true)).toBe("As 50 mais recentes");
    expect(counterLabel(4210, 5000)).toBe("4.210 de 5.000");
  });

  it("names days and months", () => {
    expect(journalDayTitle("2026-12-03", "2026-12-03")).toBe("Hoje");
    expect(journalDayTitle("2026-12-02", "2026-12-03")).toBe("Ontem");
    expect(journalDayTitle("2026-11-30", "2026-12-03")).toBe(
      "Segunda, 30 de novembro",
    );
    expect(journalDayTitle("2025-12-01", "2026-12-03")).toBe(
      "Segunda, 1 de dezembro de 2025",
    );
    expect(monthHeading("2026-12")).toBe("Dezembro de 2026");
  });

  it("names the deleted page by its day", () => {
    expect(pageDeletedLabel("2026-12-03", "2026-12-03")).toBe(
      "Página de hoje apagada.",
    );
    expect(pageDeletedLabel("2026-12-01", "2026-12-03")).toBe(
      "Página de 1 de dezembro apagada.",
    );
  });

  it("says when it was saved in the person's time zone", () => {
    expect(
      savedAtLabel(new Date("2026-12-04T00:14:00Z"), "America/Sao_Paulo"),
    ).toBe("Salvo às 21:14");
  });
});

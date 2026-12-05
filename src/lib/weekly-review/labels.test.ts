import { describe, expect, it } from "vitest";
import {
  budgetUseLabel,
  changeLabel,
  dayStripLabel,
  daysWrittenLabel,
  focusQuestion,
  moodChangeLabel,
  moodDaysLabel,
  sleepChangeLabel,
  sleepNightsLabel,
  stepsDoneLabel,
  weekLeftLabel,
  weekRangeLabel,
  weekTitle,
} from "./labels";
import { weekRange } from "./week";

const TODAY = "2026-12-05";

describe("weekly review labels", () => {
  it("names the week", () => {
    expect(weekTitle("2026-11-30", TODAY)).toBe("Esta semana");
    expect(weekTitle("2026-11-23", TODAY)).toBe("Semana passada");
    expect(weekTitle("2026-11-16", TODAY)).toBe("Semana de 16/nov");
    expect(weekTitle("2025-12-29", "2027-01-05")).toBe("Semana de 29/dez/25");
    expect(weekRangeLabel("2026-11-30")).toBe("30/nov – 6/dez");
  });

  it("counts the days left", () => {
    const range = weekRange("2026-11-30");
    expect(weekLeftLabel(range, "2026-12-03")).toBe("Faltam 3 dias");
    expect(weekLeftLabel(range, TODAY)).toBe("Falta 1 dia");
    expect(weekLeftLabel(range, "2026-12-06")).toBe("Último dia");
    expect(weekLeftLabel(range, "2026-12-07")).toBe("");
  });

  it("counts days and steps", () => {
    expect(moodDaysLabel(0, 7)).toBe("Nenhum dia registrado");
    expect(moodDaysLabel(1, 7)).toBe("1 de 7 dias");
    expect(moodDaysLabel(1, 1)).toBe("1 de 1 dia");
    expect(daysWrittenLabel(0)).toBe("Nenhum dia");
    expect(daysWrittenLabel(1)).toBe("1 dia");
    expect(daysWrittenLabel(4)).toBe("4 dias");
    expect(stepsDoneLabel(1)).toBe("1 etapa concluída");
    expect(stepsDoneLabel(3)).toBe("3 etapas concluídas");
  });

  it("speaks of the budget and the change", () => {
    expect(budgetUseLabel(72, 100)).toBe("72% do orçamento da semana");
    expect(budgetUseLabel(10_000, 100)).toBe(
      "Mais de 999% do orçamento da semana",
    );
    expect(changeLabel(-0.12)).toBe("12% a menos que na semana anterior");
    expect(changeLabel(0.08)).toBe("8% a mais que na semana anterior");
    expect(changeLabel(0.004)).toBe("Igual à semana anterior");
    expect(moodChangeLabel(3.42)).toBe("Semana anterior: 3,4");
  });

  it("describes a day of the strip", () => {
    expect(
      dayStripLabel({
        day: "2026-11-30",
        mood: 4,
        habitsDone: 2,
        habitsScheduled: 3,
        wrote: true,
        future: false,
      }),
    ).toBe("Segunda, 30/nov: humor Bem; 2 de 3 hábitos; escreveu no diário");
    expect(
      dayStripLabel({
        day: "2026-12-06",
        mood: null,
        habitsDone: 0,
        habitsScheduled: 0,
        wrote: false,
        future: true,
      }),
    ).toBe("Domingo, 6/dez: ainda não chegou");
  });

  it("asks the focus question", () => {
    expect(focusQuestion("2026-11-30", TODAY)).toBe(
      "Qual é o seu foco nesta semana?",
    );
    expect(focusQuestion("2026-12-07", TODAY)).toBe(
      "Qual é o seu foco para a próxima semana?",
    );
  });
});

describe("sleep labels", () => {
  it("counts the nights recorded", () => {
    expect(sleepNightsLabel(0, 7)).toBe("Nenhuma noite registrada");
    expect(sleepNightsLabel(1, 7)).toBe("1 de 7 noites registradas");
    expect(sleepNightsLabel(5, 7)).toBe("5 de 7 noites registradas");
  });

  it("says the change from the week before", () => {
    expect(sleepChangeLabel(40)).toBe("40 min a mais que na semana anterior");
    expect(sleepChangeLabel(-70)).toBe("1h10 a menos que na semana anterior");
    expect(sleepChangeLabel(14)).toBe("Igual à semana anterior");
  });
});

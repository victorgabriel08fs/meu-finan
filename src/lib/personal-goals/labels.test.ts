import { describe, expect, it } from "vitest";
import {
  areaLabel,
  completedLabel,
  goalDeadlineLabel,
  paceLabel,
  stepsLabel,
} from "./labels";

const TODAY = "2026-12-03";
const active = (deadline: string | null) =>
  goalDeadlineLabel({ status: "active", deadline, completedOn: null }, TODAY);

describe("personal goal labels", () => {
  it("counts steps", () => {
    expect(stepsLabel(0, 0)).toBe("Sem etapas");
    expect(stepsLabel(1, 1)).toBe("1 de 1 etapa");
    expect(stepsLabel(3, 5)).toBe("3 de 5 etapas");
  });

  it("reads the deadline", () => {
    expect(active(null)).toBeNull();
    expect(active("2026-12-31")).toBe("Até 31/dez");
    expect(active("2028-03-15")).toBe("Até 15/mar/28");
    expect(active("2026-12-15")).toBe("Faltam 12 dias");
    expect(active("2026-12-04")).toBe("Prazo amanhã");
    expect(active(TODAY)).toBe("Prazo hoje");
    expect(active("2026-12-02")).toBe("O prazo passou há 1 dia");
    expect(active("2026-11-30")).toBe("O prazo passou há 3 dias");
    expect(
      goalDeadlineLabel(
        { status: "done", deadline: "2026-12-10", completedOn: "2026-12-01" },
        TODAY,
      ),
    ).toBeNull();
    expect(
      goalDeadlineLabel(
        { status: "done", deadline: "2026-11-10", completedOn: "2026-12-01" },
        TODAY,
      ),
    ).toBeNull();
  });

  it("reads completion, pace and area", () => {
    expect(completedLabel("2026-12-02", TODAY)).toBe("Concluída em 2/dez");
    expect(completedLabel("2025-12-02", TODAY)).toBe("Concluída em 2/dez/25");
    expect(paceLabel("ahead")).toBe("Adiantada para o prazo");
    expect(paceLabel("on_track")).toBe("No ritmo do prazo");
    expect(paceLabel("behind")).toBe("Um pouco atrás do ritmo do prazo");
    expect(areaLabel("professional")).toBe("Profissional");
  });
});

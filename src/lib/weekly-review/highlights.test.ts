import { describe, expect, it } from "vitest";
import { type WeekHighlightsInput, weekHighlights } from "./highlights";

const empty: WeekHighlightsInput = {
  phase: "past",
  budget: null,
  spentCents: 0,
  previousSpentCents: 0,
  habits: { done: 0, target: 0 },
  mood: { average: null, recorded: 0 },
  previousMood: { average: null, recorded: 0 },
  sleep: { averageMinutes: null, recorded: 0 },
  previousSleep: { averageMinutes: null, recorded: 0 },
  lateNights: null,
  previousLateNights: null,
  goalsCompleted: [],
  stepsDone: 0,
  journalDays: 0,
};
const ids = (input: Partial<WeekHighlightsInput>) =>
  weekHighlights({ ...empty, ...input }).map((h) => h.id);

describe("weekHighlights", () => {
  it("says nothing about an empty week", () => {
    expect(ids({})).toEqual([]);
  });

  it("speaks of the budget", () => {
    expect(ids({ budget: { budgetCents: 100, spentCents: 101 } })).toEqual([
      "budget_over",
    ]);
    expect(ids({ budget: { budgetCents: 100, spentCents: 100 } })).toEqual([
      "budget_kept",
    ]);
    expect(
      ids({ phase: "current", budget: { budgetCents: 100, spentCents: 40 } }),
    ).toEqual(["budget_so_far"]);
    const [over] = weekHighlights({
      ...empty,
      budget: { budgetCents: 1000, spentCents: 1250 },
    });
    expect(over?.text).toBe(
      "Os gastos ficaram 25% acima do orçamento da semana.",
    );
  });

  it("compares spending only without a budget, in a past week, at 10%", () => {
    expect(ids({ spentCents: 90, previousSpentCents: 100 })).toEqual([
      "spending_down",
    ]);
    expect(ids({ spentCents: 91, previousSpentCents: 100 })).toEqual([]);
    expect(ids({ spentCents: 110, previousSpentCents: 100 })).toEqual([
      "spending_up",
    ]);
    expect(
      ids({ phase: "current", spentCents: 200, previousSpentCents: 100 }),
    ).toEqual([]);
    expect(ids({ spentCents: 200, previousSpentCents: 0 })).toEqual([]);
  });

  it("speaks of the habits", () => {
    expect(ids({ habits: { done: 5, target: 5 } })).toEqual(["habits_all"]);
    expect(ids({ habits: { done: 3, target: 5 } })).toEqual(["habits_most"]);
    expect(ids({ habits: { done: 2, target: 5 } })).toEqual([]);
    expect(ids({ phase: "current", habits: { done: 5, target: 5 } })).toEqual([
      "habits_most",
    ]);
  });

  it("compares the mood with 3 days each and 0.3 points", () => {
    const prev = { average: 3, recorded: 3 };
    expect(
      ids({ mood: { average: 3.3, recorded: 3 }, previousMood: prev }),
    ).toEqual(["mood_up"]);
    expect(
      ids({ mood: { average: 2.7, recorded: 3 }, previousMood: prev }),
    ).toEqual(["mood_down"]);
    expect(
      ids({ mood: { average: 3.2, recorded: 3 }, previousMood: prev }),
    ).toEqual([]);
    expect(
      ids({ mood: { average: 4, recorded: 2 }, previousMood: prev }),
    ).toEqual([]);
  });

  it("keeps one per subject, by priority, up to 3", () => {
    const result = weekHighlights({
      ...empty,
      budget: { budgetCents: 100, spentCents: 50 },
      habits: { done: 5, target: 5 },
      mood: { average: 4, recorded: 5 },
      previousMood: { average: 3, recorded: 5 },
      goalsCompleted: [{ name: "Correr 5 km" }],
      stepsDone: 2,
      journalDays: 4,
    });
    expect(result.map((h) => h.id)).toEqual([
      "goal_done",
      "budget_kept",
      "habits_all",
    ]);
    expect(result[0]?.text).toBe("Você concluiu a meta “Correr 5 km”.");
    for (const h of result) expect(h.text).not.toMatch(/R\$/);
  });

  it("counts steps and journal days", () => {
    expect(ids({ stepsDone: 1, journalDays: 3 })).toEqual([
      "steps_done",
      "journal_days",
    ]);
    expect(ids({ journalDays: 2 })).toEqual([]);
  });
});

describe("sleep highlights", () => {
  const nights = (averageMinutes: number, recorded = 4) => ({
    averageMinutes,
    recorded,
  });

  it("says a change of 30 minutes or more per night, neutrally", () => {
    const [more] = weekHighlights({
      ...empty,
      sleep: nights(460),
      previousSleep: nights(420),
    });
    expect(more).toEqual({
      id: "sleep_more",
      tone: "neutral",
      text: "Você dormiu em média 40 min a mais por noite que na semana anterior.",
    });
    const [less] = weekHighlights({
      ...empty,
      sleep: nights(350),
      previousSleep: nights(420),
    });
    expect(less?.id).toBe("sleep_less");
    expect(less?.text).toBe(
      "Você dormiu em média 1h10 a menos por noite que na semana anterior.",
    );
  });

  it("needs 30 minutes and 3 nights in each week", () => {
    expect(ids({ sleep: nights(449.4), previousSleep: nights(420) })).toEqual(
      [],
    );
    expect(ids({ sleep: nights(480, 2), previousSleep: nights(420) })).toEqual(
      [],
    );
    expect(ids({ sleep: nights(480), previousSleep: nights(420, 2) })).toEqual(
      [],
    );
  });

  it("comes after the other subjects but before the Diário", () => {
    expect(
      ids({
        sleep: nights(480),
        previousSleep: nights(420),
        journalDays: 4,
        stepsDone: 1,
        habits: { done: 7, target: 7 },
      }),
    ).toEqual(["habits_all", "steps_done", "sleep_more"]);
  });
});

describe("late-night highlights", () => {
  it("says more or fewer nights with small expenses late at night, neutrally", () => {
    expect(
      weekHighlights({ ...empty, lateNights: 3, previousLateNights: 1 }),
    ).toEqual([
      {
        id: "late_nights_more",
        tone: "neutral",
        text: "Gastos pequenos tarde da noite em 3 noites, contra 1 na semana anterior.",
      },
    ]);
    expect(
      weekHighlights({ ...empty, lateNights: 1, previousLateNights: 4 }),
    ).toEqual([
      {
        id: "late_nights_less",
        tone: "neutral",
        text: "Gastos pequenos tarde da noite em 1 noite, contra 4 na semana anterior.",
      },
    ]);
  });

  it("needs 2 nights and a change of 2, and enough data", () => {
    expect(ids({ lateNights: 2, previousLateNights: 1 })).toEqual([]);
    expect(ids({ lateNights: 1, previousLateNights: 0 })).toEqual([]);
    expect(ids({ lateNights: 0, previousLateNights: 2 })).toEqual([
      "late_nights_less",
    ]);
    expect(ids({ lateNights: 5, previousLateNights: null })).toEqual([]);
    expect(ids({ lateNights: null, previousLateNights: 5 })).toEqual([]);
  });

  it("comes before the sleep and the Diário", () => {
    expect(
      ids({
        sleep: { averageMinutes: 480, recorded: 4 },
        previousSleep: { averageMinutes: 420, recorded: 4 },
        lateNights: 4,
        previousLateNights: 0,
        journalDays: 4,
        stepsDone: 1,
      }),
    ).toEqual(["steps_done", "late_nights_more", "sleep_more"]);
  });
});

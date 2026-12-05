import { describe, expect, it } from "vitest";
import { type FocusSuggestionsInput, focusSuggestions } from "./suggestions";

const empty: FocusSuggestionsInput = {
  budgetItems: [],
  habits: [],
  goals: [],
  mood: { average: null, recorded: 0 },
};

describe("focusSuggestions", () => {
  it("suggests nothing without data", () => {
    expect(focusSuggestions(empty)).toEqual([]);
  });

  it("orders budget, habit, goal and keeps 3", () => {
    expect(
      focusSuggestions({
        budgetItems: [
          {
            name: "Lazer",
            spentCents: 120,
            budgetCents: 100,
            pace: { status: "over" },
          },
          {
            name: "Mercado",
            spentCents: 200,
            budgetCents: 100,
            pace: { status: "over" },
          },
          {
            name: "Casa",
            spentCents: 10,
            budgetCents: 100,
            pace: { status: "on_track" },
          },
        ],
        habits: [
          { name: "Ler", ratio: 0.5 },
          { name: "Água", ratio: 0.2 },
          { name: "Correr", ratio: 1 },
        ],
        goals: [
          { name: "Inglês", deadline: null, next: { title: "Aula 3" } },
          { name: "Mudança", deadline: "2027-01-10", next: null },
        ],
        mood: { average: 2, recorded: 4 },
      }),
    ).toEqual([
      "Gastar menos com Mercado",
      "Manter “Água” em dia",
      "Avançar na meta “Mudança”",
    ]);
  });

  it("uses the next step, suggests rest and drops repeats", () => {
    expect(
      focusSuggestions({
        ...empty,
        goals: [
          {
            name: "Inglês",
            deadline: null,
            next: { title: "Reservar  um tempo para descansar" },
          },
        ],
        mood: { average: 2.5, recorded: 3 },
      }),
    ).toEqual(["Reservar um tempo para descansar"]);
  });

  it("cuts at 140 characters", () => {
    const [first] = focusSuggestions({
      ...empty,
      goals: [{ name: "x", deadline: null, next: { title: "a".repeat(200) } }],
    });
    expect(first).toHaveLength(140);
  });
});

import { describe, expect, it } from "vitest";
import { habitWeek } from "@/lib/habits/stats";
import { weekHabits } from "./habits";
import { weekRange } from "./week";

const MONDAY = "2026-11-30";
const TODAY = "2026-12-05";
const range = weekRange(MONDAY);
const base = { icon: "droplet", color: "cat-1" };

describe("weekHabits", () => {
  it("adds up min(done, target) and each day", () => {
    const daily = habitWeek({
      frequency: { kind: "daily" },
      startsOn: "2026-11-01",
      checks: ["2026-11-30", "2026-12-01"],
      today: TODAY,
      monday: MONDAY,
    });
    const twice = habitWeek({
      frequency: { kind: "weekly", times: 2 },
      startsOn: "2026-11-01",
      checks: ["2026-11-30", "2026-12-02", "2026-12-03"],
      today: TODAY,
      monday: MONDAY,
    });
    const later = habitWeek({
      frequency: { kind: "daily" },
      startsOn: "2026-12-10",
      checks: [],
      today: "2026-12-10",
      monday: MONDAY,
    });
    const result = weekHabits(
      [
        { ...base, id: "a", name: "Água", weekly: false, week: daily },
        { ...base, id: "b", name: "Ler", weekly: true, week: twice },
        { ...base, id: "c", name: "Novo", weekly: false, week: later },
      ],
      range,
    );
    expect(result.habits.map((h) => h.id)).toEqual(["a", "b"]);
    expect(result.done).toBe(2 + 2);
    expect(result.target).toBe(7 + 2);
    expect(result.habits[1]?.met).toBe(true);
    expect(result.perDay[0]).toEqual({ done: 2, scheduled: 2 });
    expect(result.perDay[1]).toEqual({ done: 1, scheduled: 1 });
    expect(result.perDay[2]).toEqual({ done: 1, scheduled: 2 });
  });

  it("has no ratio without targets", () => {
    expect(weekHabits([], range).ratio).toBeNull();
  });
});

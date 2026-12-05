import { describe, expect, it } from "vitest";
import { weekMood } from "./mood";
import { weekRange } from "./week";

const range = weekRange("2026-11-30");

describe("weekMood", () => {
  it("averages and distributes the week's days only", () => {
    const result = weekMood(
      [
        { day: "2026-11-29", level: 1 },
        { day: "2026-11-30", level: 4 },
        { day: "2026-12-01", level: 5 },
        { day: "2026-12-03", level: 3 },
      ],
      range,
      "2026-12-05",
    );
    expect(result.average).toBe(4);
    expect(result.recorded).toBe(3);
    expect(result.elapsed).toBe(6);
    expect(result.distribution).toEqual({ 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 });
    expect(result.byDay).toEqual([4, 5, null, 3, null, null, null]);
  });

  it("has no average without entries", () => {
    expect(weekMood([], range, "2026-12-10").average).toBeNull();
    expect(weekMood([], range, "2026-12-10").elapsed).toBe(7);
  });
});

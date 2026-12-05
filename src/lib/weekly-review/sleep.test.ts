import { describe, expect, it } from "vitest";
import { weekSleep } from "./sleep";
import { weekRange } from "./week";

const range = weekRange("2026-11-30");

describe("weekSleep", () => {
  it("averages the week's nights and lays them out Monday first", () => {
    const result = weekSleep(
      [
        { day: "2026-11-29", minutes: 600, quality: 5, energy: 5 },
        { day: "2026-11-30", minutes: 420, quality: 4, energy: 3 },
        { day: "2026-12-02", minutes: 360, quality: 2, energy: 2 },
      ],
      range,
      "2026-12-03",
    );
    expect(result).toEqual({
      averageMinutes: 390,
      averageQuality: 3,
      averageEnergy: 2.5,
      recorded: 2,
      elapsed: 4,
      byDay: [420, null, 360, null, null, null, null],
    });
  });

  it("has no averages without nights", () => {
    const result = weekSleep([], range, "2026-12-10");
    expect(result.averageMinutes).toBeNull();
    expect(result.recorded).toBe(0);
    expect(result.elapsed).toBe(7);
  });
});

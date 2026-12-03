import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { HABIT_ICONS } from "@/components/assistant/habit-icons-ui";
import { HABIT_FREQUENCY_KINDS as SCHEMA_KINDS } from "@/server/db/schema/enums";
import {
  frequencyFromRow,
  frequencyToRow,
  HABIT_FREQUENCY_KINDS,
  HABIT_ICON_NAMES,
  type HabitFrequency,
  isScheduled,
  maskToWeekdays,
  normalizeHabitName,
  weekdaysToMask,
  weekStartOf,
} from "./rules";

describe("habit rules", () => {
  it("round-trips every non-empty set of weekdays through the mask", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { minLength: 1 }),
        (days) => {
          const mask = weekdaysToMask(days);
          expect(mask).toBeGreaterThanOrEqual(1);
          expect(mask).toBeLessThanOrEqual(127);
          expect(maskToWeekdays(mask)).toEqual([...days].sort());
        },
      ),
    );
  });

  it("maps a frequency to the row and back", () => {
    const frequencies: HabitFrequency[] = [
      { kind: "daily" },
      { kind: "weekdays", days: [1, 3, 5] },
      { kind: "weekly", times: 3 },
    ];
    for (const frequency of frequencies) {
      expect(frequencyFromRow(frequencyToRow(frequency))).toEqual(frequency);
    }
  });

  it("plans weekdays only on the chosen days, the others every day", () => {
    const mwf = { kind: "weekdays", days: [1, 3, 5] } as const;
    const days = { ...mwf, days: [...mwf.days] };
    expect(isScheduled(days, "2026-10-12")).toBe(true); // Monday
    expect(isScheduled(days, "2026-10-13")).toBe(false);
    expect(isScheduled({ kind: "weekly", times: 2 }, "2026-10-13")).toBe(true);
    expect(isScheduled({ kind: "daily" }, "2026-10-13")).toBe(true);
  });

  it("starts the week on the Monday on or before the day", () => {
    expect(weekStartOf("2026-10-14")).toBe("2026-10-12");
    expect(weekStartOf("2026-10-12")).toBe("2026-10-12");
    expect(weekStartOf("2026-10-18")).toBe("2026-10-12");
    fc.assert(
      fc.property(
        fc.date({
          min: new Date("2000-01-01T00:00Z"),
          max: new Date("2100-01-01T00:00Z"),
          noInvalidDate: true,
        }),
        (date) => {
          const day = date.toISOString().slice(0, 10);
          const monday = weekStartOf(day);
          expect(new Date(`${monday}T00:00Z`).getUTCDay()).toBe(1);
          expect(monday <= day).toBe(true);
        },
      ),
    );
  });

  it("normalizes names", () => {
    expect(normalizeHabitName("  Ler   10 páginas ")).toBe("Ler 10 páginas");
  });

  it("keeps the frequency kinds in step with the schema", () => {
    expect([...HABIT_FREQUENCY_KINDS]).toEqual([...SCHEMA_KINDS]);
  });

  it("has an icon for every allowed name", () => {
    for (const name of HABIT_ICON_NAMES) expect(HABIT_ICONS[name]).toBeTruthy();
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, iso, parse } from "@/lib/finance/dates";
import {
  dayRange,
  elapsedDays,
  isFocusEditable,
  isWeekStart,
  normalizeWeeklyFocus,
  oldestWeekStart,
  resolveWeek,
  shiftWeek,
  weeklyCardState,
  weekPhase,
  weekRange,
} from "./week";

// Saturday, 5 Dec 2026; the week runs from Monday 30 Nov.
const TODAY = "2026-12-05";
const MONDAY = "2026-11-30";

describe("weeks", () => {
  it("knows a Monday", () => {
    expect(isWeekStart(MONDAY)).toBe(true);
    expect(isWeekStart("2026-12-01")).toBe(false);
    expect(isWeekStart("2026-02-30")).toBe(false);
    expect(isWeekStart("lixo")).toBe(false);
  });

  it("resolves ?semana=", () => {
    expect(resolveWeek(undefined, TODAY)).toBe(MONDAY);
    expect(resolveWeek("lixo", TODAY)).toBe(MONDAY);
    expect(resolveWeek(["2026-11-25", "x"], TODAY)).toBe("2026-11-23");
    expect(resolveWeek("2026-11-25", TODAY)).toBe("2026-11-23");
    expect(resolveWeek("2027-01-20", TODAY)).toBe(MONDAY);
    expect(resolveWeek(shiftWeek(MONDAY, -60), TODAY)).toBe(
      oldestWeekStart(TODAY),
    );
    expect(oldestWeekStart(TODAY)).toBe(shiftWeek(MONDAY, -52));
  });

  it("always resolves to a Monday in range (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -800, max: 400 }), (offset) => {
        const day = iso(addDays(parse(TODAY), offset));
        const week = resolveWeek(day, TODAY);
        expect(dayOfWeek(parse(week))).toBe(1);
        expect(week >= oldestWeekStart(TODAY)).toBe(true);
        expect(week <= MONDAY).toBe(true);
      }),
    );
  });

  it("crosses the year", () => {
    expect(weekRange("2026-12-28").days).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(resolveWeek("2027-01-02", "2027-01-05")).toBe("2026-12-28");
  });

  it("counts the days lived and the phase", () => {
    expect(elapsedDays(weekRange(MONDAY), TODAY)).toBe(6);
    expect(elapsedDays(weekRange("2026-11-23"), TODAY)).toBe(7);
    expect(weekPhase(MONDAY, TODAY)).toBe("current");
    expect(weekPhase("2026-11-23", TODAY)).toBe("past");
  });

  it("lets only the current and the next focus change", () => {
    expect(isFocusEditable(MONDAY, TODAY)).toBe(true);
    expect(isFocusEditable("2026-12-07", TODAY)).toBe(true);
    expect(isFocusEditable("2026-11-23", TODAY)).toBe(false);
    expect(isFocusEditable("2026-12-14", TODAY)).toBe(false);
  });

  it("normalizes the focus", () => {
    expect(normalizeWeeklyFocus("  Dormir \n cedo ")).toBe("Dormir cedo");
    expect(normalizeWeeklyFocus("   ")).toBeNull();
    expect(normalizeWeeklyFocus(null)).toBeNull();
  });
});

describe("weeklyCardState", () => {
  const state = (day: string, current: boolean, next: boolean) =>
    weeklyCardState({
      todayIso: day,
      hasCurrentFocus: current,
      hasNextFocus: next,
    });

  it("asks for the review on the weekend", () => {
    for (const day of ["2026-12-05", "2026-12-06"]) {
      expect(state(day, true, false)).toBe("review_weekend");
      expect(state(day, false, false)).toBe("review_weekend");
      expect(state(day, false, true)).toBe("next_set");
    }
  });

  it("looks back on Monday without a focus", () => {
    expect(state("2026-11-30", false, false)).toBe("review_last_week");
    expect(state("2026-11-30", true, false)).toBe("focus");
  });

  it("asks for a focus from Tuesday to Friday", () => {
    for (const day of [
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]) {
      expect(state(day, false, true)).toBe("choose_focus");
      expect(state(day, true, false)).toBe("focus");
    }
  });
});

describe("dayRange", () => {
  it("lists every day of a month", () => {
    const october = dayRange("2026-10-01", "2026-10-31");
    expect(october.days).toHaveLength(31);
    expect(october.start).toBe("2026-10-01");
    expect(october.end).toBe("2026-10-31");
  });

  it("handles February and leap years", () => {
    expect(dayRange("2026-02-01", "2026-02-28").days).toHaveLength(28);
    expect(dayRange("2028-02-01", "2028-02-29").days).toHaveLength(29);
  });

  it("handles a period from the 5th to the 4th", () => {
    const period = dayRange("2026-10-05", "2026-11-04");
    expect(period.days).toHaveLength(31);
    expect(period.days[26]).toBe("2026-10-31");
    expect(period.days[27]).toBe("2026-11-01");
  });

  it("is one day when start equals end", () => {
    expect(dayRange("2026-10-05", "2026-10-05").days).toEqual(["2026-10-05"]);
  });
});

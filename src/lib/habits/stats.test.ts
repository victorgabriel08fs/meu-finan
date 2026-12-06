import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, iso, parse } from "@/lib/finance/dates";
import type { HabitFrequency } from "./rules";
import { habitCalendar, habitPeriod, habitStats, habitWeek } from "./stats";

// Wednesday, 14 Oct 2026; the week runs from Monday the 12th.
const TODAY = "2026-10-14";
const day = (offset: number) => iso(addDays(parse(TODAY), offset));
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => day(from + i));
const daily: HabitFrequency = { kind: "daily" };
const workdays: HabitFrequency = { kind: "weekdays", days: [1, 2, 3, 4, 5] };
const thrice: HabitFrequency = { kind: "weekly", times: 3 };

function stats(
  frequency: HabitFrequency,
  checks: string[],
  startsOn = day(-60),
) {
  return habitStats({ frequency, startsOn, checks, today: TODAY });
}

describe("habitStats, daily", () => {
  it("does not break the streak while today is pending", () => {
    expect(stats(daily, range(-5, -1)).streak).toEqual({
      count: 5,
      unit: "day",
    });
  });

  it("counts today once done", () => {
    expect(stats(daily, range(-5, 0)).streak.count).toBe(6);
  });

  it("breaks at a missed day", () => {
    expect(stats(daily, [day(-3), day(-1)]).streak.count).toBe(1);
    expect(stats(daily, [day(-3), day(-1)]).best.count).toBe(1);
  });

  it("is due every day and knows today's mark", () => {
    const result = stats(daily, [day(0)]);
    expect(result.dueToday).toBe(true);
    expect(result.doneToday).toBe(true);
  });

  it("moves the start back to an older mark", () => {
    const result = stats(daily, [day(-10)], day(-2));
    expect(result.effectiveStart).toBe(day(-10));
  });

  it("strips the last 7 days, today last", () => {
    const strip = stats(daily, [day(-1)]).strip;
    expect(strip).toHaveLength(7);
    expect(strip[6]).toMatchObject({ day: TODAY, done: false, editable: true });
    expect(strip[5]).toMatchObject({ day: day(-1), done: true });
  });
});

describe("habitStats, chosen weekdays", () => {
  it("skips the weekend without breaking", () => {
    // Friday 9, Monday 12, Tuesday 13 done; today (Wednesday) pending.
    const result = stats(workdays, [day(-5), day(-2), day(-1)]);
    expect(result.streak.count).toBe(3);
  });

  it("ignores a mark on a day that is not planned", () => {
    // Saturday 10.
    expect(stats(workdays, [day(-4)]).streak.count).toBe(0);
  });

  it("targets the planned days of the week", () => {
    const result = stats(workdays, [day(-2)]);
    expect(result.week).toMatchObject({
      from: day(-2),
      to: day(4),
      done: 1,
      target: 5,
    });
  });

  it("is not due on a day off", () => {
    const sunday = habitStats({
      frequency: workdays,
      startsOn: "2026-09-01",
      checks: [],
      today: "2026-10-18",
    });
    expect(sunday.dueToday).toBe(false);
    expect(sunday.strip[6].editable).toBe(false);
  });
});

describe("habitStats, N times a week", () => {
  it("does not break while the current week is not met", () => {
    // Last week: 3 marks; this week: 1.
    const result = stats(thrice, [day(-9), day(-8), day(-7), day(-2)]);
    expect(result.streak).toEqual({ count: 1, unit: "week" });
    expect(result.dueToday).toBe(true);
  });

  it("breaks at a week not met", () => {
    const result = stats(thrice, [
      day(-16),
      day(-15),
      day(-14),
      day(-9),
      day(-8),
    ]);
    expect(result.streak.count).toBe(0);
    expect(result.best.count).toBe(1);
  });

  it("makes the first week proportional", () => {
    // Created on Friday 9: Friday to Sunday is 3 days, min(3, 3) = 3.
    const result = habitStats({
      frequency: { kind: "weekly", times: 5 },
      startsOn: day(-5),
      checks: [day(-5), day(-4), day(-3)],
      today: TODAY,
    });
    expect(result.streak.count).toBe(1);
  });

  it("leaves the week's list once met and not done today", () => {
    const result = stats({ kind: "weekly", times: 2 }, [day(-2), day(-1)]);
    expect(result.week.done).toBe(2);
    expect(result.dueToday).toBe(false);
  });
});

describe("habitStats, recent rate", () => {
  it("is null in the first week", () => {
    const result = stats(daily, [day(0)], day(-1));
    expect(result.recentRate.ratio).toBeNull();
  });

  it("counts the 4 complete weeks before this one", () => {
    const result = stats(daily, range(-30, -3), day(-60));
    expect(result.recentRate.target).toBe(28);
    expect(result.recentRate.done).toBe(28);
    expect(result.recentRate.ratio).toBe(1);
  });
});

describe("habitStats, properties", () => {
  const offsets = fc.uniqueArray(fc.integer({ min: -40, max: 0 }), {
    maxLength: 41,
  });
  const frequencies = fc.constantFrom<HabitFrequency>(daily, workdays, thrice, {
    kind: "weekdays",
    days: [0, 6],
  });

  it("stays within bounds and keeps the best ≥ the streak", () => {
    fc.assert(
      fc.property(frequencies, offsets, (frequency, list) => {
        const result = stats(frequency, list.map(day), day(-40));
        expect(result.streak.count).toBeGreaterThanOrEqual(0);
        expect(result.streak.count).toBeLessThanOrEqual(41);
        expect(result.best.count).toBeGreaterThanOrEqual(result.streak.count);
        const ratio = result.recentRate.ratio;
        if (ratio !== null) {
          expect(ratio).toBeGreaterThanOrEqual(0);
          expect(ratio).toBeLessThanOrEqual(1);
        }
      }),
    );
  });

  it("never loses ground when a mark from the start on is added", () => {
    fc.assert(
      fc.property(
        frequencies,
        offsets,
        fc.integer({ min: -40, max: 0 }),
        (frequency, list, extra) => {
          const before = stats(frequency, list.map(day), day(-40));
          const after = stats(frequency, [...list, extra].map(day), day(-40));
          expect(after.streak.count).toBeGreaterThanOrEqual(
            before.streak.count,
          );
          expect(after.best.count).toBeGreaterThanOrEqual(before.best.count);
          expect(after.week.done).toBeGreaterThanOrEqual(before.week.done);
        },
      ),
    );
  });

  it("offers no day before the start, so a mark can never move it back", () => {
    fc.assert(
      fc.property(
        frequencies,
        offsets,
        fc.integer({ min: -10, max: 0 }),
        (frequency, list, start) => {
          const days = list.filter((offset) => offset >= start).map(day);
          const before = stats(frequency, days, day(start));
          for (const cell of before.strip) {
            if (cell.day < day(start)) expect(cell.editable).toBe(false);
          }
          // Any day the strip offers keeps the streak, the best and the week.
          for (const cell of before.strip.filter((c) => c.editable)) {
            const after = stats(frequency, [...days, cell.day], day(start));
            expect(after.effectiveStart).toBe(day(start));
            expect(after.streak.count).toBeGreaterThanOrEqual(
              before.streak.count,
            );
            expect(after.best.count).toBeGreaterThanOrEqual(before.best.count);
            expect(after.week.done).toBeGreaterThanOrEqual(before.week.done);
          }
        },
      ),
    );
  });

  it("does not depend on the order or repeats of the marks", () => {
    fc.assert(
      fc.property(frequencies, offsets, (frequency, list) => {
        const days = list.map(day);
        const shuffled = [...days].reverse().concat(days);
        expect(stats(frequency, shuffled, day(-40))).toEqual(
          stats(frequency, days, day(-40)),
        );
      }),
    );
  });

  it("counts every day since the start when all are done", () => {
    expect(stats(daily, range(-40, 0), day(-40)).streak.count).toBe(41);
  });
});

describe("habitCalendar", () => {
  it("lays out 5 weeks Monday to Sunday ending with this one", () => {
    const weeks = habitCalendar({
      frequency: daily,
      startsOn: day(-3),
      checks: [day(-1)],
      today: TODAY,
      weeks: 5,
    });
    expect(weeks).toHaveLength(5);
    expect(weeks[4][0].day).toBe("2026-10-12");
    expect(weeks[4][6]).toMatchObject({
      day: "2026-10-18",
      future: true,
      scheduled: false,
    });
    expect(weeks[4][1]).toMatchObject({
      day: day(-1),
      done: true,
      editable: true,
    });
    expect(weeks[3][0]).toMatchObject({ scheduled: false, editable: false });
  });
});

describe("habitWeek", () => {
  const week = (
    frequency: HabitFrequency,
    checks: string[],
    monday: string,
    startsOn = day(-60),
  ) => habitWeek({ frequency, startsOn, checks, today: TODAY, monday });

  it("counts a past week", () => {
    const result = week(workdays, [day(-9), day(-8), day(-5)], day(-9));
    expect(result).toMatchObject({ from: day(-9), to: day(-3) });
    expect(result.done).toBe(3);
    expect(result.target).toBe(5);
    expect(result.days.map((d) => d.scheduled)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("has no target before the creation", () => {
    expect(week(daily, [], day(-16), day(-2)).target).toBe(0);
  });

  it("makes the first week of N times proportional", () => {
    // Created on Saturday the 10th: two days of that week left.
    expect(week(thrice, [], day(-9), day(-4)).target).toBe(2);
  });

  it("equals the current week of habitStats (property)", () => {
    const frequency = fc.constantFrom(daily, workdays, thrice);
    const checks = fc.array(fc.integer({ min: -40, max: 0 }).map(day));
    fc.assert(
      fc.property(
        frequency,
        checks,
        fc.integer({ min: -40, max: 0 }),
        (f, c, start) => {
          const startsOn = day(start);
          const current = habitStats({
            frequency: f,
            startsOn,
            checks: c,
            today: TODAY,
          }).week;
          const result = week(f, c, current.from, startsOn);
          expect({
            from: result.from,
            to: result.to,
            done: result.done,
            target: result.target,
          }).toEqual(current);
        },
      ),
    );
  });
});

describe("habitPeriod", () => {
  // October 2026: Thursday the 1st to Saturday the 31st.
  const from = "2026-10-01";
  const to = "2026-10-31";
  const NOW = "2026-11-10";
  const period = (
    frequency: HabitFrequency,
    checks: string[],
    startsOn = "2026-09-01",
    over: { from?: string; to?: string } = {},
  ) =>
    habitPeriod({
      frequency,
      startsOn,
      checks,
      today: NOW,
      from: over.from ?? from,
      to: over.to ?? to,
    });
  const octoberDays = (last: number) =>
    Array.from(
      { length: last },
      (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`,
    );

  it("daily: every day is planned, the marks outside the interval do not count", () => {
    expect(
      period(daily, [...octoberDays(10), "2026-09-30", "2026-11-01"]),
    ).toEqual({ done: 10, target: 31 });
  });

  it("weekdays: only the planned days", () => {
    // 22 weekdays in October 2026; the 5th (Mon) is planned, the 3rd (Sat) is not.
    expect(period(workdays, ["2026-10-05", "2026-10-03"])).toEqual({
      done: 1,
      target: 22,
    });
  });

  it("weekly: proportional weeks at the borders, done never above target", () => {
    // Weeks: 28/9 (4 days in October: round(3×4/7)=2), four full weeks of 3, and 26/10 (6 days: round(3×6/7)=3).
    const result = period(thrice, [
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
      "2026-10-04",
    ]);
    // First week: 4 marks, target 2 → 2; target = 2 + 3×3 + 3 (weeks of 5, 12, 19, 26/10).
    expect(result.target).toBe(2 + 3 + 3 + 3 + 3);
    expect(result.done).toBe(2);
  });

  it("starts at the effective start: nothing before it", () => {
    const result = period(daily, [], "2026-10-20");
    expect(result).toEqual({ done: 0, target: 12 });
  });

  it("a mark before the start moves it back", () => {
    expect(period(daily, ["2026-10-02"], "2026-10-20").target).toBe(30);
  });

  it("a habit that starts after the interval has no target", () => {
    expect(period(daily, [], "2026-11-02")).toEqual({ done: 0, target: 0 });
  });

  it("keeps done within target", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(daily, workdays, thrice),
        fc.array(fc.integer({ min: -5, max: 40 }), { maxLength: 40 }),
        (frequency, offsets) => {
          const checks = offsets.map((o) =>
            iso(addDays(parse("2026-09-26"), o)),
          );
          const result = period(frequency, checks);
          expect(result.done).toBeLessThanOrEqual(result.target);
          expect(result.done).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
});

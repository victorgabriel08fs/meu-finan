import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, daysBetween, iso, parse } from "@/lib/finance/dates";
import {
  allStepsDone,
  deadlineStatus,
  goalPace,
  goalProgress,
  hubGoals,
  nextStep,
} from "./progress";
import type { PersonalGoalStatus } from "./rules";

const TODAY = "2026-12-03";
const day = (offset: number) => iso(addDays(parse(TODAY), offset));
const steps = (done: boolean[]) =>
  done.map((d, i) => ({ id: `s${i}`, done: d, sortOrder: i }));

describe("goalProgress, nextStep, allStepsDone", () => {
  it("counts the steps", () => {
    expect(goalProgress([])).toEqual({ done: 0, total: 0, ratio: null });
    expect(goalProgress(steps([true, true, false, false, false]))).toEqual({
      done: 2,
      total: 5,
      ratio: 0.4,
    });
    expect(allStepsDone([])).toBe(false);
    expect(allStepsDone(steps([true, true]))).toBe(true);
  });

  it("takes the first open step by sortOrder", () => {
    const list = [
      { id: "c", done: false, sortOrder: 5 },
      { id: "a", done: true, sortOrder: 0 },
      { id: "b", done: false, sortOrder: 2 },
    ];
    expect(nextStep(list)?.id).toBe("b");
    expect(nextStep(steps([true]))).toBeNull();
  });

  it("keeps the ratio within 0..1 and never lowers it when a step is done", () => {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { maxLength: 30 }),
        fc.nat(),
        (marks, at) => {
          const before = goalProgress(marks.map((done) => ({ done })));
          if (before.ratio !== null) {
            expect(before.ratio).toBeGreaterThanOrEqual(0);
            expect(before.ratio).toBeLessThanOrEqual(1);
          }
          if (marks.length === 0) return;
          const next = [...marks];
          next[at % next.length] = true;
          const after = goalProgress(next.map((done) => ({ done })));
          expect(after.done).toBeGreaterThanOrEqual(before.done);
          expect(after.ratio ?? 0).toBeGreaterThanOrEqual(before.ratio ?? 0);
        },
      ),
    );
  });

  it("never picks a done step, and picks the lowest open sortOrder", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            done: fc.boolean(),
            sortOrder: fc.integer({ min: 0, max: 40 }),
          }),
        ),
        (list) => {
          const next = nextStep(list);
          const open = list.filter((s) => !s.done);
          if (open.length === 0) {
            expect(next).toBeNull();
            return;
          }
          expect(next?.done).toBe(false);
          expect(next?.sortOrder).toBe(
            Math.min(...open.map((s) => s.sortOrder)),
          );
        },
      ),
    );
  });
});

describe("deadlineStatus", () => {
  const active = (deadline: string | null) =>
    deadlineStatus({
      deadline,
      today: TODAY,
      status: "active",
      completedOn: null,
    });

  it("reads each kind", () => {
    expect(active(null)).toEqual({ kind: "none" });
    expect(active(TODAY)).toEqual({ kind: "today" });
    expect(active(day(1))).toEqual({ kind: "soon", days: 1 });
    expect(active(day(14))).toEqual({ kind: "soon", days: 14 });
    expect(active(day(15))).toEqual({ kind: "future", days: 15 });
    expect(active(day(-1))).toEqual({ kind: "overdue", days: 1 });
    expect(
      deadlineStatus({
        deadline: day(5),
        today: TODAY,
        status: "archived",
        completedOn: null,
      }),
    ).toEqual({ kind: "none" });
  });

  it("says whether a done goal met its deadline", () => {
    const done = (completedOn: string) =>
      deadlineStatus({
        deadline: day(0),
        today: TODAY,
        status: "done",
        completedOn,
      });
    expect(done(day(-2))).toEqual({ kind: "met", early: true });
    expect(done(day(0))).toEqual({ kind: "met", early: true });
    expect(done(day(1))).toEqual({ kind: "met", early: false });
  });

  it("counts the days as the distance to the deadline", () => {
    fc.assert(
      fc.property(fc.integer({ min: -400, max: 400 }), (offset) => {
        const status = active(day(offset));
        const distance = Math.abs(
          daysBetween(parse(TODAY), parse(day(offset))),
        );
        if ("days" in status) expect(status.days).toBe(distance);
        else expect(distance).toBe(0);
      }),
    );
  });
});

describe("goalPace", () => {
  const pace = (ratio: number | null, deadline: string | null = day(70)) =>
    goalPace({ startedOn: day(-30), deadline, today: TODAY, ratio });

  it("is null without a deadline, steps, or after the deadline", () => {
    expect(pace(0.5, null)).toBeNull();
    expect(pace(null)).toBeNull();
    expect(
      goalPace({
        startedOn: day(-30),
        deadline: day(-1),
        today: TODAY,
        ratio: 0.2,
      }),
    ).toBeNull();
    expect(
      goalPace({ startedOn: TODAY, deadline: TODAY, today: TODAY, ratio: 0.2 }),
    ).toBeNull();
  });

  it("compares with the expected share and its margin", () => {
    // 30 of 100 days gone: expected 0.3.
    expect(pace(0.3)).toBe("on_track");
    expect(pace(0.45)).toBe("ahead");
    expect(pace(0.44)).toBe("on_track");
    expect(pace(0.15)).toBe("on_track");
    expect(pace(0.14)).toBe("behind");
  });

  it("never gets worse with more steps done", () => {
    const rank = { behind: 0, on_track: 1, ahead: 2 } as const;
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.integer({ min: 1, max: 300 }),
        fc.integer({ min: 0, max: 300 }),
        (a, b, span, gone) => {
          const input = {
            startedOn: day(-Math.min(gone, span)),
            deadline: day(span - Math.min(gone, span)),
            today: TODAY,
          };
          const low = goalPace({ ...input, ratio: Math.min(a, b) });
          const high = goalPace({ ...input, ratio: Math.max(a, b) });
          if (low === null || high === null) return;
          expect(rank[high]).toBeGreaterThanOrEqual(rank[low]);
        },
      ),
    );
  });
});

describe("hubGoals", () => {
  type G = {
    id: string;
    status: PersonalGoalStatus;
    deadline: string | null;
    sortOrder: number;
  };
  const goal = (
    id: string,
    deadline: string | null,
    sortOrder: number,
    status: PersonalGoalStatus = "active",
  ): G => ({
    id,
    deadline,
    sortOrder,
    status,
  });

  it("puts overdue first, then by deadline, then the rest in order", () => {
    const goals = [
      goal("a", null, 0),
      goal("b", day(20), 1),
      goal("c", day(-3), 2),
      goal("d", day(5), 3),
      goal("e", day(-10), 4),
      goal("f", day(1), 5, "done"),
      goal("g", null, 6, "archived"),
    ];
    expect(hubGoals(goals, TODAY, 10).map((g) => g.id)).toEqual([
      "e",
      "c",
      "d",
      "b",
      "a",
    ]);
    expect(hubGoals(goals, TODAY).map((g) => g.id)).toEqual(["e", "c", "d"]);
  });

  it("does not depend on the input order", () => {
    const arb = fc.uniqueArray(
      fc.record({
        id: fc.uuid(),
        status: fc.constantFrom<PersonalGoalStatus>(
          "active",
          "done",
          "archived",
        ),
        deadline: fc.option(fc.integer({ min: -30, max: 30 }).map(day), {
          nil: null,
        }),
        sortOrder: fc.integer({ min: 0, max: 20 }),
      }),
      { selector: (g) => g.id, maxLength: 12 },
    );
    fc.assert(
      fc.property(arb, (goals) => {
        const reversed = [...goals].reverse();
        expect(hubGoals(reversed, TODAY)).toEqual(hubGoals(goals, TODAY));
      }),
    );
  });
});

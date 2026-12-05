import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, iso, parse } from "./dates";
import { periodForMonth } from "./period";
import {
  proratedBudgetCents,
  type WeekBudgetInput,
  weekBudget,
} from "./week-budget";

const shift = (day: string, n: number) => iso(addDays(parse(day), n));

const period = (month: string, startDay: number) => {
  const p = periodForMonth(
    { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) },
    startDay,
  );
  return { month, start: iso(p.start), end: iso(p.end) };
};

const food = {
  categoryId: "food",
  name: "Alimentação",
  icon: "utensils",
  color: "cat-1",
};
const fun = { categoryId: "fun", name: "Lazer", icon: "film", color: "cat-2" };

// Monday 9 – Sunday 15 Nov 2026, inside November (30 days).
const NOV: WeekBudgetInput = {
  start: "2026-11-09",
  end: "2026-11-15",
  today: "2026-11-20",
  periods: [period("2026-11", 1)],
  budgets: [{ ...food, month: "2026-11", budgetCents: 300_000 }],
  expenses: [],
};

describe("proratedBudgetCents", () => {
  it("shares the budget by days", () => {
    expect(proratedBudgetCents(300_000, 7, 30)).toBe(70_000);
    expect(proratedBudgetCents(310_000, 0, 31)).toBe(0);
  });

  it("rejects invalid arguments", () => {
    expect(() => proratedBudgetCents(-1, 1, 30)).toThrow(RangeError);
    expect(() => proratedBudgetCents(100, 31, 30)).toThrow(RangeError);
    expect(() => proratedBudgetCents(100, 1.5, 30)).toThrow(RangeError);
    expect(() => proratedBudgetCents(100, 1, 0)).toThrow(RangeError);
  });
});

describe("weekBudget", () => {
  it("gives a week inside a period 7/30 of the budget", () => {
    const result = weekBudget({
      ...NOV,
      expenses: [
        {
          categoryId: "food",
          parentId: null,
          day: "2026-11-10",
          cents: 20_000,
        },
      ],
    });
    expect(result.budget?.items).toHaveLength(1);
    expect(result.budget?.items[0]).toMatchObject({
      budgetCents: 70_000,
      spentCents: 20_000,
    });
    expect(result.budget?.total.budgetCents).toBe(70_000);
    expect(result.spentCents).toBe(20_000);
    expect(result.unbudgetedCents).toBe(0);
  });

  it("shares two periods with different budgets (start day 5)", () => {
    // Monday 2 – Sunday 8 Nov: 2–4 in October's period (5/out–4/nov, 31
    // days), 5–8 in November's (5/nov–4/dez, 30 days).
    const result = weekBudget({
      start: "2026-11-02",
      end: "2026-11-08",
      today: "2026-11-20",
      periods: [period("2026-10", 5), period("2026-11", 5)],
      budgets: [
        { ...food, month: "2026-10", budgetCents: 310_000 },
        { ...food, month: "2026-11", budgetCents: 600_000 },
      ],
      expenses: [],
    });
    expect(result.budget?.items[0]?.budgetCents).toBe(
      Math.round((310_000 * 3) / 31 + (600_000 * 4) / 30),
    );
  });

  it("counts a category only on days whose period budgets it", () => {
    const result = weekBudget({
      start: "2026-11-02",
      end: "2026-11-08",
      today: "2026-11-20",
      periods: [period("2026-10", 5), period("2026-11", 5)],
      budgets: [{ ...food, month: "2026-11", budgetCents: 300_000 }],
      expenses: [
        { categoryId: "food", parentId: null, day: "2026-11-03", cents: 5_000 },
        { categoryId: "food", parentId: null, day: "2026-11-06", cents: 7_000 },
      ],
    });
    expect(result.budget?.items[0]?.spentCents).toBe(7_000);
    expect(result.unbudgetedCents).toBe(5_000);
    expect(result.spentCents).toBe(12_000);
  });

  it("counts subcategories in the parent and an old subcategory budget alone", () => {
    const result = weekBudget({
      ...NOV,
      budgets: [
        { ...food, month: "2026-11", budgetCents: 300_000 },
        {
          categoryId: "market",
          name: "Mercado",
          icon: "cart",
          color: "cat-1",
          month: "2026-11",
          budgetCents: 150_000,
        },
      ],
      expenses: [
        {
          categoryId: "market",
          parentId: "food",
          day: "2026-11-10",
          cents: 4_000,
        },
        { categoryId: "food", parentId: null, day: "2026-11-11", cents: 1_000 },
      ],
    });
    const byId = new Map(result.budget?.items.map((i) => [i.categoryId, i]));
    expect(byId.get("food")?.spentCents).toBe(5_000);
    expect(byId.get("market")?.spentCents).toBe(4_000);
    // Counted twice across items: never a negative "fora do orçamento".
    expect(result.unbudgetedCents).toBe(0);
  });

  it("lets a refund reduce a day, never below 0", () => {
    const result = weekBudget({
      ...NOV,
      expenses: [
        { categoryId: "food", parentId: null, day: "2026-11-10", cents: 3_000 },
        {
          categoryId: "food",
          parentId: null,
          day: "2026-11-11",
          cents: -5_000,
        },
      ],
    });
    expect(result.byDay.map((d) => d.cents)).toEqual([0, 3_000, 0, 0, 0, 0, 0]);
    expect(result.budget?.items[0]?.spentCents).toBe(3_000);
  });

  it("leaves uncategorized spending out of the items but in the total", () => {
    const result = weekBudget({
      ...NOV,
      expenses: [
        { categoryId: null, parentId: null, day: "2026-11-12", cents: 2_500 },
      ],
    });
    expect(result.spentCents).toBe(2_500);
    expect(result.budget?.items[0]?.spentCents).toBe(0);
    expect(result.unbudgetedCents).toBe(2_500);
  });

  it("orders by status, then by use", () => {
    const result = weekBudget({
      ...NOV,
      today: "2026-11-10",
      budgets: [
        { ...food, month: "2026-11", budgetCents: 300_000 },
        { ...fun, month: "2026-11", budgetCents: 30_000 },
      ],
      expenses: [
        { categoryId: "food", parentId: null, day: "2026-11-09", cents: 1_000 },
        { categoryId: "fun", parentId: null, day: "2026-11-09", cents: 9_000 },
      ],
    });
    expect(result.budget?.items.map((i) => i.categoryId)).toEqual([
      "fun",
      "food",
    ]);
    expect(result.budget?.items[0]?.pace.status).toBe("over");
  });

  it("paces over the week: ahead mid-week, on track after it", () => {
    const input = {
      ...NOV,
      expenses: [
        {
          categoryId: "food",
          parentId: null,
          day: "2026-11-09",
          cents: 30_000,
        },
      ],
    };
    expect(
      weekBudget({ ...input, today: "2026-11-10" }).budget?.total.pace.status,
    ).toBe("ahead");
    expect(weekBudget(input).budget?.total.pace.status).toBe("on_track");
  });

  it("drops items whose share rounds to 0", () => {
    const result = weekBudget({
      ...NOV,
      budgets: [{ ...food, month: "2026-11", budgetCents: 2 }],
    });
    expect(result.budget).toBeNull();
  });

  it("keeps its invariants (property)", () => {
    const day = fc.integer({ min: 0, max: 6 });
    const line = fc.record({
      categoryId: fc.constantFrom("food", "fun", null),
      parentId: fc.constant(null),
      offset: day,
      cents: fc.integer({ min: -50_000, max: 200_000 }),
    });
    fc.assert(
      fc.property(
        fc.array(line, { maxLength: 30 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (lines, a, b) => {
          const result = weekBudget({
            ...NOV,
            budgets: [
              { ...food, month: "2026-11", budgetCents: a },
              { ...fun, month: "2026-11", budgetCents: b },
            ],
            expenses: lines.map(({ offset, ...rest }) => ({
              ...rest,
              day: shift(NOV.start, offset),
            })),
          });
          expect(result.byDay).toHaveLength(7);
          for (const d of result.byDay)
            expect(d.cents).toBeGreaterThanOrEqual(0);
          expect(result.spentCents).toBe(
            result.byDay.reduce((s, d) => s + d.cents, 0),
          );
          expect(result.unbudgetedCents).toBeGreaterThanOrEqual(0);
          if (result.budget) {
            expect(result.budget.total.budgetCents).toBe(
              result.budget.items.reduce((s, i) => s + i.budgetCents, 0),
            );
          }
        },
      ),
    );
  });

  it("adds up to the monthly budget over the weeks of a period (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 0, max: 5_000_000 }),
        (startDay, month, budgetCents) => {
          const label = `2026-${String(month).padStart(2, "0")}`;
          const p = period(label, startDay);
          // Every Monday from the week holding the start to the end.
          const back = (dayOfWeek(parse(p.start)) + 6) % 7;
          let total = 0;
          let weeks = 0;
          for (
            let monday = shift(p.start, -back);
            monday <= p.end;
            monday = shift(monday, 7)
          ) {
            weeks += 1;
            const result = weekBudget({
              start: monday,
              end: shift(monday, 6),
              today: "2030-01-01",
              periods: [p],
              budgets: [{ ...food, month: label, budgetCents }],
              expenses: [],
            });
            total += result.budget?.total.budgetCents ?? 0;
          }
          expect(Math.abs(total - budgetCents)).toBeLessThanOrEqual(weeks);
        },
      ),
    );
  });
});

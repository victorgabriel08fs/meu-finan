import { type BudgetPace, budgetPace } from "./budget";
import { addDays, daysBetween, iso, parse } from "./dates";
import { assertCents } from "./money";

/**
 * The share of a monthly budget that falls on `overlapDays` of a financial
 * period `periodDays` long: budget × overlap / period, unrounded (the caller
 * rounds once per category). Throws RangeError for non-integers, negatives or
 * an overlap longer than the period.
 */
export function proratedBudgetCents(
  budgetCents: number,
  overlapDays: number,
  periodDays: number,
): number {
  assertCents(budgetCents, "budgetCents");
  if (budgetCents < 0) {
    throw new RangeError(
      `budgetCents must not be negative (received ${budgetCents})`,
    );
  }
  if (!Number.isSafeInteger(periodDays) || periodDays < 1) {
    throw new RangeError(
      `periodDays must be a positive integer (received ${periodDays})`,
    );
  }
  if (
    !Number.isSafeInteger(overlapDays) ||
    overlapDays < 0 ||
    overlapDays > periodDays
  ) {
    throw new RangeError(
      `overlapDays must be an integer from 0 to ${periodDays} (received ${overlapDays})`,
    );
  }
  return (budgetCents * overlapDays) / periodDays;
}

export type WeekBudgetInput = {
  /** First and last day of the week, `YYYY-MM-DD`. */
  start: string;
  end: string;
  today: string;
  /** The financial periods the week touches (at most two), by their month. */
  periods: { month: string; start: string; end: string }[];
  /** Monthly budgets of those months (`month` = `YYYY-MM`). */
  budgets: {
    month: string;
    categoryId: string;
    name: string;
    icon: string;
    color: string;
    budgetCents: number;
  }[];
  /** −Σ paid expenses per day and category (refunds may make it negative). */
  expenses: {
    categoryId: string | null;
    parentId: string | null;
    day: string;
    cents: number;
  }[];
};

export type WeekBudgetItem = {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  budgetCents: number;
  spentCents: number;
  pace: BudgetPace;
};

export type WeekBudget = {
  /** Σ byDay. */
  spentCents: number;
  /** The 7 days in order, each ≥ 0. */
  byDay: { day: string; cents: number }[];
  budget: {
    items: WeekBudgetItem[];
    total: { budgetCents: number; spentCents: number; pace: BudgetPace };
  } | null;
  /** Spending that no item of the week counts (≥ 0). */
  unbudgetedCents: number;
};

const STATUS_ORDER = { over: 0, ahead: 1, on_track: 2, scheduled: 3 } as const;

/**
 * Spending of a week against its share of the monthly budgets (Assistente,
 * revisão semanal):
 * - Each day's spending is max(0, Σ of the day), as the Calendário counts it.
 * - The week's budget of a category is round(Σ over the periods it touches of
 *   budget × days of the week in the period / days of the period): a week
 *   inside one 30-day period gets 7/30 of it.
 * - A category's spending counts the lines of the category and of its
 *   subcategories (an old budget on a subcategory counts that subcategory
 *   only), max(0, …) per day, and only on days whose period has a budget for
 *   it (each entry counts once per budget, as `getBudgets`).
 * - The status is `budgetPace` over the 7 days (nothing scheduled); items
 *   whose share rounds to 0 stay out; the total is the sum of the rows.
 */
export function weekBudget(input: WeekBudgetInput): WeekBudget {
  const { start, end, today } = input;
  const length = daysBetween(parse(start), parse(end)) + 1;
  if (length < 1) throw new RangeError("end must not be before start");
  const days = Array.from({ length }, (_, i) => iso(addDays(parse(start), i)));

  const totals = new Map<string, number>();
  for (const line of input.expenses) {
    assertCents(line.cents, "expenses.cents");
    totals.set(line.day, (totals.get(line.day) ?? 0) + line.cents);
  }
  const byDay = days.map((day) => ({
    day,
    cents: Math.max(0, totals.get(day) ?? 0),
  }));
  const spentCents = byDay.reduce((sum, d) => sum + d.cents, 0);

  const periodOf = (day: string) =>
    input.periods.find((p) => p.start <= day && day <= p.end) ?? null;
  const overlap = (p: { start: string; end: string }) =>
    days.filter((day) => p.start <= day && day <= p.end).length;

  type Draft = Omit<WeekBudgetItem, "pace" | "budgetCents"> & {
    raw: number;
    months: Set<string>;
  };
  const drafts = new Map<string, Draft>();
  for (const row of input.budgets) {
    const period = input.periods.find((p) => p.month === row.month);
    if (!period) continue;
    const share = proratedBudgetCents(
      row.budgetCents,
      overlap(period),
      daysBetween(parse(period.start), parse(period.end)) + 1,
    );
    const draft = drafts.get(row.categoryId) ?? {
      categoryId: row.categoryId,
      name: row.name,
      icon: row.icon,
      color: row.color,
      spentCents: 0,
      raw: 0,
      months: new Set<string>(),
    };
    draft.raw += share;
    draft.months.add(row.month);
    drafts.set(row.categoryId, draft);
  }

  let countedCents = 0;
  const items: WeekBudgetItem[] = [];
  for (const draft of drafts.values()) {
    let spent = 0;
    for (const day of days) {
      const period = periodOf(day);
      if (!period || !draft.months.has(period.month)) continue;
      let sum = 0;
      for (const line of input.expenses) {
        if (line.day !== day) continue;
        if (
          line.categoryId === draft.categoryId ||
          line.parentId === draft.categoryId
        ) {
          sum += line.cents;
        }
      }
      spent += Math.max(0, sum);
    }
    countedCents += spent;
    const budgetCents = Math.round(draft.raw);
    if (budgetCents <= 0) continue;
    items.push({
      categoryId: draft.categoryId,
      name: draft.name,
      icon: draft.icon,
      color: draft.color,
      budgetCents,
      spentCents: spent,
      pace: weekPace(budgetCents, spent, start, end, today),
    });
  }
  items.sort(
    (a, b) =>
      STATUS_ORDER[a.pace.status] - STATUS_ORDER[b.pace.status] ||
      b.spentCents / b.budgetCents - a.spentCents / a.budgetCents,
  );

  const unbudgetedCents = Math.max(0, spentCents - countedCents);
  if (items.length === 0) {
    return { spentCents, byDay, budget: null, unbudgetedCents };
  }
  const totalBudget = items.reduce((sum, item) => sum + item.budgetCents, 0);
  const totalSpent = items.reduce((sum, item) => sum + item.spentCents, 0);
  return {
    spentCents,
    byDay,
    budget: {
      items,
      total: {
        budgetCents: totalBudget,
        spentCents: totalSpent,
        pace: weekPace(totalBudget, totalSpent, start, end, today),
      },
    },
    unbudgetedCents,
  };
}

function weekPace(
  budgetCents: number,
  spentCents: number,
  start: string,
  end: string,
  today: string,
): BudgetPace {
  return budgetPace({
    budgetCents,
    spentCents,
    scheduledCents: 0,
    period: { start: parse(start), end: parse(end) },
    today: parse(today),
  });
}

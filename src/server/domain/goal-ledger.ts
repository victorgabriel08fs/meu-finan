// Contributions to a goal without a linked account that left one of the
// person's accounts: one `adjustment` entry carrying `goal_id`, counted in the
// goal's saved amount (`goals.initial_cents`). Deleting such an entry takes it
// back out of the goal; restoring it puts it back. Kept apart from goals.ts so
// transactions.ts can use it without an import cycle.
import { and, eq, sql } from "drizzle-orm";
import type { Executor } from "@/server/db/client";
import { goals, type TxnKind } from "@/server/db/schema";

export type GoalLedgerRow = {
  goalId: string | null;
  kind: TxnKind;
  amountCents: number;
};

/** An entry that is a contribution to a goal without a linked account. */
export function isGoalContribution(row: GoalLedgerRow): boolean {
  return row.goalId !== null && row.kind === "adjustment";
}

/** Magnitude per goal of the contributions among `rows`. */
function totalsByGoal(rows: readonly GoalLedgerRow[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!isGoalContribution(row)) continue;
    const goalId = row.goalId as string;
    totals.set(goalId, (totals.get(goalId) ?? 0) + Math.abs(row.amountCents));
  }
  return totals;
}

/**
 * Takes deleted contributions back out of their goals' saved amount, never
 * below zero (archived goals included). Pass the transaction's `tx`.
 */
export async function revertGoalContributions(
  tx: Executor,
  userId: string,
  rows: readonly GoalLedgerRow[],
): Promise<void> {
  for (const [goalId, cents] of totalsByGoal(rows)) {
    await tx
      .update(goals)
      .set({ initialCents: sql`greatest(${goals.initialCents} - ${cents}, 0)` })
      .where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
  }
}

/** Puts restored contributions back into their goals' saved amount. */
export async function reapplyGoalContributions(
  tx: Executor,
  userId: string,
  rows: readonly GoalLedgerRow[],
): Promise<void> {
  for (const [goalId, cents] of totalsByGoal(rows)) {
    await tx
      .update(goals)
      .set({ initialCents: sql`${goals.initialCents} + ${cents}` })
      .where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
  }
}

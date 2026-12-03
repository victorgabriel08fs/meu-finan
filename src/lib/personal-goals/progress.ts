/**
 * Progress, deadline and pace of a personal goal. Pure; dates are local
 * `YYYY-MM-DD` strings handled by the finance engine.
 */
import { daysBetween, parse } from "@/lib/finance/dates";
import {
  PERSONAL_GOAL_PACE_MARGIN,
  PERSONAL_GOAL_SOON_DAYS,
  PERSONAL_GOALS_HUB_MAX,
  type PersonalGoalStatus,
} from "./rules";

export type GoalProgress = {
  done: number;
  total: number;
  /** done / total; null without steps. */
  ratio: number | null;
};

export function goalProgress(
  steps: readonly { done: boolean }[],
): GoalProgress {
  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  return { done, total, ratio: total === 0 ? null : done / total };
}

/** The first open step by sortOrder (ties keep the array's order), or null. */
export function nextStep<T extends { done: boolean; sortOrder: number }>(
  steps: readonly T[],
): T | null {
  let best: T | null = null;
  for (const step of steps) {
    if (step.done) continue;
    if (best === null || step.sortOrder < best.sortOrder) best = step;
  }
  return best;
}

export function allStepsDone(steps: readonly { done: boolean }[]): boolean {
  return steps.length > 0 && steps.every((step) => step.done);
}

export type DeadlineStatus =
  | { kind: "none" }
  | { kind: "future"; days: number }
  | { kind: "soon"; days: number }
  | { kind: "today" }
  | { kind: "overdue"; days: number }
  | { kind: "met"; early: boolean };

const between = (from: string, to: string) =>
  daysBetween(parse(from), parse(to));

/** Where the goal stands against its deadline, from today's point of view. */
export function deadlineStatus(input: {
  deadline: string | null;
  today: string;
  status: PersonalGoalStatus;
  completedOn: string | null;
}): DeadlineStatus {
  const { deadline, today, status, completedOn } = input;
  if (status === "done" && completedOn !== null) {
    return { kind: "met", early: deadline === null || completedOn <= deadline };
  }
  if (deadline === null || status !== "active") return { kind: "none" };
  const days = between(today, deadline);
  if (days === 0) return { kind: "today" };
  if (days < 0) return { kind: "overdue", days: -days };
  if (days <= PERSONAL_GOAL_SOON_DAYS) return { kind: "soon", days };
  return { kind: "future", days };
}

export type GoalPace = "ahead" | "on_track" | "behind";

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * The steps done against the time gone between the start and the deadline.
 * Null without a deadline or steps, with a deadline not after the start, or
 * once the deadline has passed (the deadline label says it then).
 */
export function goalPace(input: {
  startedOn: string;
  deadline: string | null;
  today: string;
  ratio: number | null;
}): GoalPace | null {
  const { startedOn, deadline, today, ratio } = input;
  if (deadline === null || ratio === null) return null;
  const span = between(startedOn, deadline);
  if (span <= 0 || today > deadline) return null;
  const expected = clamp01(between(startedOn, today) / span);
  if (ratio >= expected + PERSONAL_GOAL_PACE_MARGIN) return "ahead";
  if (ratio < expected - PERSONAL_GOAL_PACE_MARGIN) return "behind";
  return "on_track";
}

type HubCandidate = {
  id: string;
  status: PersonalGoalStatus;
  deadline: string | null;
  sortOrder: number;
};

function hubRank(goal: HubCandidate, today: string): number {
  if (goal.deadline === null) return 2;
  return goal.deadline < today ? 0 : 1;
}

/**
 * The active goals the hub shows: overdue first (the oldest deadline first),
 * then by deadline, then those without one in the person's order.
 */
export function hubGoals<T extends HubCandidate>(
  goals: readonly T[],
  today: string,
  limit: number = PERSONAL_GOALS_HUB_MAX,
): T[] {
  return goals
    .filter((goal) => goal.status === "active")
    .sort((a, b) => {
      const rank = hubRank(a, today) - hubRank(b, today);
      if (rank !== 0) return rank;
      if (
        a.deadline !== null &&
        b.deadline !== null &&
        a.deadline !== b.deadline
      ) {
        return a.deadline < b.deadline ? -1 : 1;
      }
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, limit);
}

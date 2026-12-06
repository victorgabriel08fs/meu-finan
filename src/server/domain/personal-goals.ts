// Personal goals of the Assistente (flag `assistente_pessoal`): goals without
// money split into steps. Every query is scoped by ctx.userId and every id
// received is checked against it in the same query; the composite foreign
// keys (step → goal, goal → financial goal, same person) are the second
// barrier. Sensitive data: never logged.
import {
  and,
  asc,
  between,
  count,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  max,
  sql,
} from "drizzle-orm";
import { addMonthsToDate, iso } from "@/lib/finance";
import {
  PERSONAL_GOAL_AREA_INVALID,
  PERSONAL_GOAL_DEADLINE_FAR,
  PERSONAL_GOAL_DEADLINE_PAST,
  PERSONAL_GOAL_FINANCIAL_NOT_FOUND,
  PERSONAL_GOAL_LIMIT,
  PERSONAL_GOAL_NAME_EMPTY,
  PERSONAL_GOAL_NAME_LONG,
  PERSONAL_GOAL_NOT_ACTIVE,
  PERSONAL_GOAL_NOT_FOUND,
  PERSONAL_GOAL_ORDER_CHANGED,
  STEP_EMPTY,
  STEP_LIMIT,
  STEP_LONG,
  STEP_NOT_FOUND,
  STEP_ORDER_CHANGED,
} from "@/lib/personal-goals/messages";
import {
  type GoalProgress,
  goalProgress,
  hubGoals,
  nextStep,
} from "@/lib/personal-goals/progress";
import {
  goalStatus,
  isPersonalGoalArea,
  normalizeGoalText,
  PERSONAL_GOAL_DEADLINE_MAX_YEARS,
  PERSONAL_GOAL_NAME_MAX,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
  PERSONAL_GOALS_ACTIVE_MAX,
  type PersonalGoalArea,
  type PersonalGoalStatus,
} from "@/lib/personal-goals/rules";
import { db, type Executor } from "@/server/db/client";
import { goals, personalGoalSteps, personalGoals } from "@/server/db/schema";
import type { UserContext } from "./context";
import { DomainError } from "./errors";
import { getGoal } from "./goals";
import { lockPerson } from "./person-lock";

export {
  PERSONAL_GOAL_AREA_INVALID,
  PERSONAL_GOAL_DEADLINE_FAR,
  PERSONAL_GOAL_DEADLINE_PAST,
  PERSONAL_GOAL_FINANCIAL_NOT_FOUND,
  PERSONAL_GOAL_LIMIT,
  PERSONAL_GOAL_NAME_EMPTY,
  PERSONAL_GOAL_NAME_LONG,
  PERSONAL_GOAL_NOT_ACTIVE,
  PERSONAL_GOAL_NOT_FOUND,
  PERSONAL_GOAL_ORDER_CHANGED,
  STEP_EMPTY,
  STEP_LIMIT,
  STEP_LONG,
  STEP_NOT_FOUND,
  STEP_ORDER_CHANGED,
} from "@/lib/personal-goals/messages";

export type PersonalGoalStep = {
  id: string;
  title: string;
  sortOrder: number;
  done: boolean;
};

export type PersonalGoal = {
  id: string;
  name: string;
  area: PersonalGoalArea;
  deadline: string | null;
  financialGoalId: string | null;
  startedOn: string;
  sortOrder: number;
  completedOn: string | null;
  status: PersonalGoalStatus;
  steps: PersonalGoalStep[];
  progress: GoalProgress;
  next: PersonalGoalStep | null;
};

export type PersonalGoalInput = {
  name: string;
  area: PersonalGoalArea;
  deadline: string | null;
  financialGoalId: string | null;
};

const columns = {
  id: personalGoals.id,
  name: personalGoals.name,
  area: personalGoals.area,
  deadline: personalGoals.deadline,
  financialGoalId: personalGoals.financialGoalId,
  startedOn: personalGoals.startedOn,
  sortOrder: personalGoals.sortOrder,
  completedOn: personalGoals.completedOn,
  archivedAt: personalGoals.archivedAt,
};

type GoalRow = {
  id: string;
  name: string;
  area: PersonalGoalArea;
  deadline: string | null;
  financialGoalId: string | null;
  startedOn: string;
  sortOrder: number;
  completedOn: string | null;
  archivedAt: Date | null;
};

function toGoal(row: GoalRow, steps: PersonalGoalStep[]): PersonalGoal {
  const { archivedAt: _archivedAt, ...fields } = row;
  return {
    ...fields,
    status: goalStatus(row),
    steps,
    progress: goalProgress(steps),
    next: nextStep(steps),
  };
}

const owned = (ctx: UserContext, id: string) =>
  and(eq(personalGoals.id, id), eq(personalGoals.userId, ctx.userId));

const ownedStep = (ctx: UserContext, id: string) =>
  and(eq(personalGoalSteps.id, id), eq(personalGoalSteps.userId, ctx.userId));

const stepsOf = (ctx: UserContext, goalId: string) =>
  and(
    eq(personalGoalSteps.userId, ctx.userId),
    eq(personalGoalSteps.goalId, goalId),
  );

const isActive = and(
  isNull(personalGoals.completedOn),
  isNull(personalGoals.archivedAt),
);

function validText(
  text: string,
  limit: number,
  empty: string,
  long: string,
): string {
  const normalized = normalizeGoalText(text);
  if (normalized === "") throw new DomainError(empty);
  if (normalized.length > limit) throw new DomainError(long);
  return normalized;
}

const validName = (name: string) =>
  validText(
    name,
    PERSONAL_GOAL_NAME_MAX,
    PERSONAL_GOAL_NAME_EMPTY,
    PERSONAL_GOAL_NAME_LONG,
  );

const validTitle = (title: string) =>
  validText(title, PERSONAL_GOAL_STEP_MAX, STEP_EMPTY, STEP_LONG);

function validArea(area: string): PersonalGoalArea {
  if (!isPersonalGoalArea(area)) {
    throw new DomainError(PERSONAL_GOAL_AREA_INVALID);
  }
  return area;
}

/**
 * From today up to 10 years ahead. Editing a goal without changing a deadline
 * that has already passed keeps it.
 */
function validDeadline(
  ctx: UserContext,
  deadline: string | null,
  previous: string | null = null,
): string | null {
  if (deadline === null || deadline === previous) return deadline;
  if (deadline < ctx.todayIso) {
    throw new DomainError(PERSONAL_GOAL_DEADLINE_PAST);
  }
  const far = iso(
    addMonthsToDate(ctx.today, PERSONAL_GOAL_DEADLINE_MAX_YEARS * 12),
  );
  if (deadline > far) throw new DomainError(PERSONAL_GOAL_DEADLINE_FAR);
  return deadline;
}

/** An active financial goal of the person; anyone else's reads as unknown. */
async function checkFinancialGoal(
  ctx: UserContext,
  id: string,
  tx: Executor,
): Promise<void> {
  const [row] = await tx
    .select({ id: goals.id })
    .from(goals)
    .where(
      and(
        eq(goals.id, id),
        eq(goals.userId, ctx.userId),
        isNull(goals.archivedAt),
      ),
    )
    .limit(1);
  if (!row) throw new DomainError(PERSONAL_GOAL_FINANCIAL_NOT_FOUND);
}

async function activeCount(ctx: UserContext, tx: Executor): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(personalGoals)
    .where(and(eq(personalGoals.userId, ctx.userId), isActive));
  return row?.n ?? 0;
}

async function assertBelowLimit(ctx: UserContext, tx: Executor) {
  if ((await activeCount(ctx, tx)) >= PERSONAL_GOALS_ACTIVE_MAX) {
    throw new DomainError(PERSONAL_GOAL_LIMIT);
  }
}

/** After every goal of the person: a goal back in the list goes to its end. */
async function nextSortOrder(ctx: UserContext, tx: Executor): Promise<number> {
  const [row] = await tx
    .select({ last: max(personalGoals.sortOrder) })
    .from(personalGoals)
    .where(eq(personalGoals.userId, ctx.userId));
  return (row?.last ?? -1) + 1;
}

/** The steps of the given goals, in their order. */
async function loadSteps(
  ctx: UserContext,
  goalIds: readonly string[],
  executor: Executor = db,
): Promise<Map<string, PersonalGoalStep[]>> {
  const byGoal = new Map<string, PersonalGoalStep[]>(
    goalIds.map((id) => [id, []]),
  );
  if (goalIds.length === 0) return byGoal;
  const rows = await executor
    .select({
      id: personalGoalSteps.id,
      goalId: personalGoalSteps.goalId,
      title: personalGoalSteps.title,
      sortOrder: personalGoalSteps.sortOrder,
      doneAt: personalGoalSteps.doneAt,
    })
    .from(personalGoalSteps)
    .where(
      and(
        eq(personalGoalSteps.userId, ctx.userId),
        inArray(personalGoalSteps.goalId, [...goalIds]),
      ),
    )
    .orderBy(
      asc(personalGoalSteps.sortOrder),
      asc(personalGoalSteps.createdAt),
    );
  for (const row of rows) {
    byGoal.get(row.goalId)?.push({
      id: row.id,
      title: row.title,
      sortOrder: row.sortOrder,
      done: row.doneAt !== null,
    });
  }
  return byGoal;
}

type ListedGoal = PersonalGoal & { archivedAt: Date | null };

async function listRows(
  ctx: UserContext,
  executor: Executor = db,
): Promise<ListedGoal[]> {
  const rows = await executor
    .select(columns)
    .from(personalGoals)
    .where(eq(personalGoals.userId, ctx.userId))
    .orderBy(asc(personalGoals.sortOrder), asc(personalGoals.createdAt));
  const steps = await loadSteps(
    ctx,
    rows.map((row) => row.id),
    executor,
  );
  return rows.map((row) => ({
    ...toGoal(row, steps.get(row.id) ?? []),
    archivedAt: row.archivedAt,
  }));
}

const strip = ({ archivedAt: _archivedAt, ...goal }: ListedGoal) =>
  goal satisfies PersonalGoal;

/** Every goal of the person (active, done and archived) in their order. */
export async function listPersonalGoals(
  ctx: UserContext,
  executor: Executor = db,
): Promise<PersonalGoal[]> {
  return (await listRows(ctx, executor)).map(strip);
}

export type PersonalGoalsOverview = {
  active: PersonalGoal[];
  done: PersonalGoal[];
  archived: PersonalGoal[];
  limitReached: boolean;
};

export async function personalGoalsOverview(
  ctx: UserContext,
): Promise<PersonalGoalsOverview> {
  const all = await listRows(ctx);
  const active = all.filter((goal) => goal.status === "active");
  const done = all
    .filter((goal) => goal.status === "done")
    .sort((a, b) => ((a.completedOn ?? "") < (b.completedOn ?? "") ? 1 : -1));
  const archived = all
    .filter((goal) => goal.status === "archived")
    .sort(
      (a, b) => (b.archivedAt?.getTime() ?? 0) - (a.archivedAt?.getTime() ?? 0),
    );
  return {
    active: active.map(strip),
    done: done.map(strip),
    archived: archived.map(strip),
    limitReached: active.length >= PERSONAL_GOALS_ACTIVE_MAX,
  };
}

export type PersonalGoalsHub = {
  goals: PersonalGoal[];
  activeCount: number;
  doneCount: number;
  total: number;
};

/** The hub's "Próximos passos": up to 3 active goals (hubGoals). */
export async function personalGoalsHub(
  ctx: UserContext,
): Promise<PersonalGoalsHub> {
  const all = await listPersonalGoals(ctx);
  const active = all.filter((goal) => goal.status === "active");
  return {
    goals: hubGoals(active, ctx.todayIso),
    activeCount: active.length,
    doneCount: all.filter((goal) => goal.status === "done").length,
    total: all.length,
  };
}

/** One goal of the person; null for anyone else's. */
export async function getPersonalGoal(
  ctx: UserContext,
  id: string,
  executor: Executor = db,
): Promise<PersonalGoal | null> {
  const [row] = await executor
    .select(columns)
    .from(personalGoals)
    .where(owned(ctx, id))
    .limit(1);
  if (!row) return null;
  const steps = await loadSteps(ctx, [row.id], executor);
  return toGoal(row, steps.get(row.id) ?? []);
}

export type FinancialLink = {
  id: string;
  name: string;
  icon: string;
  color: string;
  currentCents: number;
  targetCents: number;
  progress: number;
  archived: boolean;
};

export type PersonalGoalDetail = {
  goal: PersonalGoal;
  financial: FinancialLink | null;
};

/**
 * The goal with a summary of its financial goal, read from `goals` while
 * rendering (getGoal reads the request's accounts and rates), never copied.
 */
export async function personalGoalDetail(
  ctx: UserContext,
  id: string,
): Promise<PersonalGoalDetail | null> {
  const goal = await getPersonalGoal(ctx, id);
  if (!goal) return null;
  const linked = goal.financialGoalId
    ? await getGoal(ctx, goal.financialGoalId)
    : null;
  return {
    goal,
    financial: linked
      ? {
          id: linked.id,
          name: linked.name,
          icon: linked.icon,
          color: linked.color,
          currentCents: linked.currentCents,
          targetCents: linked.targetCents,
          progress: linked.progress,
          archived: linked.archived,
        }
      : null,
  };
}

export async function createPersonalGoal(
  ctx: UserContext,
  input: PersonalGoalInput & { steps: readonly string[] },
): Promise<{ id: string; name: string }> {
  const name = validName(input.name);
  const area = validArea(input.area);
  const deadline = validDeadline(ctx, input.deadline);
  const steps = input.steps
    .map(normalizeGoalText)
    .filter((title) => title !== "")
    .map(validTitle);
  if (steps.length > PERSONAL_GOAL_STEPS_MAX) {
    throw new DomainError(STEP_LIMIT);
  }
  return db.transaction(async (tx) => {
    await lockPerson(ctx, tx);
    await assertBelowLimit(ctx, tx);
    if (input.financialGoalId) {
      await checkFinancialGoal(ctx, input.financialGoalId, tx);
    }
    const [row] = await tx
      .insert(personalGoals)
      .values({
        userId: ctx.userId,
        name,
        area,
        deadline,
        financialGoalId: input.financialGoalId,
        startedOn: ctx.todayIso,
        sortOrder: await nextSortOrder(ctx, tx),
      })
      .returning({ id: personalGoals.id, name: personalGoals.name });
    if (steps.length > 0) {
      await tx.insert(personalGoalSteps).values(
        steps.map((title, sortOrder) => ({
          userId: ctx.userId,
          goalId: row.id,
          title,
          sortOrder,
        })),
      );
    }
    return row;
  });
}

/** Changes name, area, deadline and financial goal; the steps stay. */
export async function updatePersonalGoal(
  ctx: UserContext,
  id: string,
  input: PersonalGoalInput,
): Promise<{ id: string; name: string }> {
  const name = validName(input.name);
  const area = validArea(input.area);
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        deadline: personalGoals.deadline,
        financialGoalId: personalGoals.financialGoalId,
      })
      .from(personalGoals)
      .where(owned(ctx, id))
      .for("update");
    if (!current) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
    const deadline = validDeadline(ctx, input.deadline, current.deadline);
    // Keeping a link to a financial goal archived since then is fine.
    if (
      input.financialGoalId &&
      input.financialGoalId !== current.financialGoalId
    ) {
      await checkFinancialGoal(ctx, input.financialGoalId, tx);
    }
    await tx
      .update(personalGoals)
      .set({ name, area, deadline, financialGoalId: input.financialGoalId })
      .where(owned(ctx, id));
    return { id, name };
  });
}

/**
 * Marks the goal done today. Open steps do not block it (the screen asks
 * first); doing it again changes nothing and says so, so the screen only
 * celebrates the first time.
 */
export async function completePersonalGoal(
  ctx: UserContext,
  id: string,
): Promise<{ name: string; alreadyDone: boolean }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select(columns)
      .from(personalGoals)
      .where(owned(ctx, id))
      .for("update");
    if (!current) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
    if (current.archivedAt !== null) {
      throw new DomainError(PERSONAL_GOAL_NOT_ACTIVE);
    }
    if (current.completedOn !== null) {
      return { name: current.name, alreadyDone: true };
    }
    await tx
      .update(personalGoals)
      .set({ completedOn: ctx.todayIso })
      .where(owned(ctx, id));
    return { name: current.name, alreadyDone: false };
  });
}

/** A done goal back to the active list, at its end (limit checked again). */
export async function reopenPersonalGoal(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  return db.transaction(async (tx) => {
    await lockPerson(ctx, tx);
    const [current] = await tx
      .select(columns)
      .from(personalGoals)
      .where(owned(ctx, id))
      .for("update");
    if (!current) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
    if (goalStatus(current) !== "done") return { name: current.name };
    await assertBelowLimit(ctx, tx);
    await tx
      .update(personalGoals)
      .set({ completedOn: null, sortOrder: await nextSortOrder(ctx, tx) })
      .where(owned(ctx, id));
    return { name: current.name };
  });
}

/** Takes the goal out of the lists, keeping its steps (and completion day). */
export async function archivePersonalGoal(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  const [row] = await db
    .update(personalGoals)
    .set({ archivedAt: sql`coalesce(${personalGoals.archivedAt}, now())` })
    .where(owned(ctx, id))
    .returning({ name: personalGoals.name });
  if (!row) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
  return row;
}

/** Back from the archive, at the end; an active one counts for the limit. */
export async function restorePersonalGoal(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  return db.transaction(async (tx) => {
    await lockPerson(ctx, tx);
    const [current] = await tx
      .select(columns)
      .from(personalGoals)
      .where(owned(ctx, id))
      .for("update");
    if (!current) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
    if (current.archivedAt === null) return { name: current.name };
    if (current.completedOn === null) await assertBelowLimit(ctx, tx);
    await tx
      .update(personalGoals)
      .set({ archivedAt: null, sortOrder: await nextSortOrder(ctx, tx) })
      .where(owned(ctx, id));
    return { name: current.name };
  });
}

/** Deletes the goal and, by cascade, its steps. */
export async function deletePersonalGoal(
  ctx: UserContext,
  id: string,
): Promise<{ name: string }> {
  const [row] = await db
    .delete(personalGoals)
    .where(owned(ctx, id))
    .returning({ name: personalGoals.name });
  if (!row) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
  return row;
}

/** Saves the order of the active goals; `ids` must be exactly that set. */
export async function reorderPersonalGoals(
  ctx: UserContext,
  ids: readonly string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: personalGoals.id, sortOrder: personalGoals.sortOrder })
      .from(personalGoals)
      .where(and(eq(personalGoals.userId, ctx.userId), isActive))
      .orderBy(asc(personalGoals.id))
      .for("update");
    assertSameSet(
      rows.map((row) => row.id),
      ids,
      PERSONAL_GOAL_ORDER_CHANGED,
    );
    for (const row of rows) {
      const sortOrder = ids.indexOf(row.id);
      if (sortOrder === row.sortOrder) continue;
      await tx
        .update(personalGoals)
        .set({ sortOrder })
        .where(owned(ctx, row.id));
    }
  });
}

function assertSameSet(
  known: readonly string[],
  ids: readonly string[],
  message: string,
) {
  const set = new Set(known);
  const unique = new Set(ids);
  if (
    unique.size !== ids.length ||
    unique.size !== set.size ||
    ids.some((id) => !set.has(id))
  ) {
    throw new DomainError(message);
  }
}

// Steps --------------------------------------------------------------------

/**
 * Locks the goal (a mutex per goal: serializes the step limit and the order)
 * and refuses a goal that is done or archived.
 */
async function lockActiveGoal(
  ctx: UserContext,
  goalId: string,
  tx: Executor,
): Promise<void> {
  const [goal] = await tx
    .select({
      completedOn: personalGoals.completedOn,
      archivedAt: personalGoals.archivedAt,
    })
    .from(personalGoals)
    .where(owned(ctx, goalId))
    .for("update");
  if (!goal) throw new DomainError(PERSONAL_GOAL_NOT_FOUND);
  if (goalStatus(goal) !== "active") {
    throw new DomainError(PERSONAL_GOAL_NOT_ACTIVE);
  }
}

async function findStep(ctx: UserContext, id: string, tx: Executor) {
  const [step] = await tx
    .select({
      goalId: personalGoalSteps.goalId,
      title: personalGoalSteps.title,
      sortOrder: personalGoalSteps.sortOrder,
      doneAt: personalGoalSteps.doneAt,
    })
    .from(personalGoalSteps)
    .where(ownedStep(ctx, id))
    .limit(1);
  if (!step) throw new DomainError(STEP_NOT_FOUND);
  return step;
}

async function stepCount(
  ctx: UserContext,
  goalId: string,
  tx: Executor,
  doneOnly = false,
): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(personalGoalSteps)
    .where(
      and(
        stepsOf(ctx, goalId),
        doneOnly ? sql`${personalGoalSteps.doneAt} is not null` : undefined,
      ),
    );
  return row?.n ?? 0;
}

/**
 * Adds a step at the end, or at `position` (the "Desfazer" of a deletion:
 * the steps from there on move one place down).
 */
export async function addStep(
  ctx: UserContext,
  input: { goalId: string; title: string; position?: number },
): Promise<{ id: string }> {
  const title = validTitle(input.title);
  return db.transaction(async (tx) => {
    await lockActiveGoal(ctx, input.goalId, tx);
    const total = await stepCount(ctx, input.goalId, tx);
    if (total >= PERSONAL_GOAL_STEPS_MAX) throw new DomainError(STEP_LIMIT);
    let sortOrder = total;
    if (input.position !== undefined && input.position < total) {
      sortOrder = Math.max(input.position, 0);
      await tx
        .update(personalGoalSteps)
        .set({ sortOrder: sql`${personalGoalSteps.sortOrder} + 1` })
        .where(
          and(
            stepsOf(ctx, input.goalId),
            gte(personalGoalSteps.sortOrder, sortOrder),
          ),
        );
    }
    const [row] = await tx
      .insert(personalGoalSteps)
      .values({ userId: ctx.userId, goalId: input.goalId, title, sortOrder })
      .returning({ id: personalGoalSteps.id });
    return row;
  });
}

export async function renameStep(
  ctx: UserContext,
  input: { id: string; title: string },
): Promise<{ title: string }> {
  const title = validTitle(input.title);
  return db.transaction(async (tx) => {
    const step = await findStep(ctx, input.id, tx);
    await lockActiveGoal(ctx, step.goalId, tx);
    await tx
      .update(personalGoalSteps)
      .set({ title })
      .where(ownedStep(ctx, input.id));
    return { title };
  });
}

/**
 * Deletes a step; the ones after it move up, so the order stays 0..n−1 and
 * the returned position puts it back in the same place.
 */
export async function deleteStep(
  ctx: UserContext,
  input: { id: string },
): Promise<{ title: string; sortOrder: number; goalId: string }> {
  return db.transaction(async (tx) => {
    const step = await findStep(ctx, input.id, tx);
    await lockActiveGoal(ctx, step.goalId, tx);
    await tx.delete(personalGoalSteps).where(ownedStep(ctx, input.id));
    await tx
      .update(personalGoalSteps)
      .set({ sortOrder: sql`${personalGoalSteps.sortOrder} - 1` })
      .where(
        and(
          stepsOf(ctx, step.goalId),
          gt(personalGoalSteps.sortOrder, step.sortOrder),
        ),
      );
    return {
      title: step.title,
      sortOrder: step.sortOrder,
      goalId: step.goalId,
    };
  });
}

/**
 * Sets whether a step is done (the desired state, never a toggle: repeating
 * it changes nothing) and returns the goal's progress after it.
 */
export async function setStepDone(
  ctx: UserContext,
  input: { id: string; done: boolean },
): Promise<{
  id: string;
  done: boolean;
  progress: { done: number; total: number };
  allDone: boolean;
}> {
  return db.transaction(async (tx) => {
    const step = await findStep(ctx, input.id, tx);
    await lockActiveGoal(ctx, step.goalId, tx);
    if ((step.doneAt !== null) !== input.done) {
      await tx
        .update(personalGoalSteps)
        .set({ doneAt: input.done ? sql`now()` : null })
        .where(ownedStep(ctx, input.id));
    }
    const total = await stepCount(ctx, step.goalId, tx);
    const done = await stepCount(ctx, step.goalId, tx, true);
    return {
      id: input.id,
      done: input.done,
      progress: { done, total },
      allDone: total > 0 && done === total,
    };
  });
}

/** Saves the order of a goal's steps; `ids` must be exactly that set. */
export async function reorderSteps(
  ctx: UserContext,
  input: { goalId: string; ids: readonly string[] },
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockActiveGoal(ctx, input.goalId, tx);
    const rows = await tx
      .select({
        id: personalGoalSteps.id,
        sortOrder: personalGoalSteps.sortOrder,
      })
      .from(personalGoalSteps)
      .where(stepsOf(ctx, input.goalId))
      .orderBy(asc(personalGoalSteps.id));
    assertSameSet(
      rows.map((row) => row.id),
      input.ids,
      STEP_ORDER_CHANGED,
    );
    for (const row of rows) {
      const sortOrder = input.ids.indexOf(row.id);
      if (sortOrder === row.sortOrder) continue;
      await tx
        .update(personalGoalSteps)
        .set({ sortOrder })
        .where(ownedStep(ctx, row.id));
    }
  });
}

export type GoalsWeekActivity = {
  /** Steps done in the week (any goal: it is history), oldest first. */
  steps: {
    id: string;
    title: string;
    goalId: string;
    goalName: string;
    area: PersonalGoalArea;
    doneAt: Date;
  }[];
  /** Goals completed in the week. */
  completed: {
    id: string;
    name: string;
    area: PersonalGoalArea;
    completedOn: string;
  }[];
  /** Active goals due in the next week. */
  deadlines: {
    id: string;
    name: string;
    area: PersonalGoalArea;
    deadline: string;
  }[];
};

/**
 * Steps done between the instants `from` and `to` (local midnights, so no
 * time zone in SQL) and goals completed from `start` to `end`, whatever the
 * length of the interval (a week, a month).
 */
export async function goalsDoneBetween(
  ctx: UserContext,
  range: { from: Date; to: Date; start: string; end: string },
): Promise<Pick<GoalsWeekActivity, "steps" | "completed">> {
  const [steps, completed] = await Promise.all([
    db
      .select({
        id: personalGoalSteps.id,
        title: personalGoalSteps.title,
        goalId: personalGoalSteps.goalId,
        goalName: personalGoals.name,
        area: personalGoals.area,
        doneAt: personalGoalSteps.doneAt,
      })
      .from(personalGoalSteps)
      .innerJoin(
        personalGoals,
        and(
          eq(personalGoals.id, personalGoalSteps.goalId),
          eq(personalGoals.userId, personalGoalSteps.userId),
        ),
      )
      .where(
        and(
          eq(personalGoalSteps.userId, ctx.userId),
          gte(personalGoalSteps.doneAt, range.from),
          lt(personalGoalSteps.doneAt, range.to),
        ),
      )
      .orderBy(asc(personalGoalSteps.doneAt)),
    db
      .select({
        id: personalGoals.id,
        name: personalGoals.name,
        area: personalGoals.area,
        completedOn: personalGoals.completedOn,
      })
      .from(personalGoals)
      .where(
        and(
          eq(personalGoals.userId, ctx.userId),
          between(personalGoals.completedOn, range.start, range.end),
        ),
      )
      .orderBy(asc(personalGoals.completedOn)),
  ]);
  return {
    steps: steps.flatMap((row) =>
      row.doneAt ? [{ ...row, doneAt: row.doneAt }] : [],
    ),
    completed: completed.flatMap((row) =>
      row.completedOn ? [{ ...row, completedOn: row.completedOn }] : [],
    ),
  };
}

/**
 * What the goals did in a week (the weekly review): `goalsDoneBetween` and
 * the active goals due from `nextStart` to `nextEnd`.
 */
export async function goalsWeekActivity(
  ctx: UserContext,
  range: {
    from: Date;
    to: Date;
    start: string;
    end: string;
    nextStart: string;
    nextEnd: string;
  },
): Promise<GoalsWeekActivity> {
  const [done, deadlines] = await Promise.all([
    goalsDoneBetween(ctx, range),
    db
      .select({
        id: personalGoals.id,
        name: personalGoals.name,
        area: personalGoals.area,
        deadline: personalGoals.deadline,
      })
      .from(personalGoals)
      .where(
        and(
          eq(personalGoals.userId, ctx.userId),
          isActive,
          between(personalGoals.deadline, range.nextStart, range.nextEnd),
        ),
      )
      .orderBy(asc(personalGoals.deadline)),
  ]);
  return {
    ...done,
    deadlines: deadlines.flatMap((row) =>
      row.deadline ? [{ ...row, deadline: row.deadline }] : [],
    ),
  };
}

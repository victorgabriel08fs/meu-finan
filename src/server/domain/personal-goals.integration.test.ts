// Personal goals of the Assistente against a real (in-memory) Postgres:
// create with steps, the 20-active limit, deadlines, the read-only link to a
// financial goal, the steps (limit, desired-state marks, order, undo of a
// deletion), done/archived goals, and isolation between accounts (the
// domain's checks and the composite foreign keys).
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// getGoal (the financial summary) reads the tagged accounts and rates.
vi.mock("next/cache", () => ({ cacheTag: vi.fn(), cacheLife: vi.fn() }));
process.env.DATABASE_URL = "pglite:memory";

type Domain = {
  context: typeof import("./context");
  goals: typeof import("./personal-goals");
};

let d: Domain;
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");
let anaSaving: string;
let anaArchivedSaving: string;
let brunoSaving: string;

// Wednesday, 14/out/2026, 12:00 in São Paulo.
const NOW = Date.UTC(2026, 9, 14, 15, 0, 0);
const TODAY = "2026-10-14";

const input = (
  name: string,
  extra: Partial<
    Parameters<typeof import("./personal-goals").createPersonalGoal>[1]
  > = {},
) => ({
  name,
  area: "studies" as const,
  deadline: null,
  financialGoalId: null,
  steps: [] as string[],
  ...extra,
});

async function wipe(userId: string) {
  const { eq } = await import("drizzle-orm");
  await db
    .delete(schema.personalGoals)
    .where(eq(schema.personalGoals.userId, userId));
}

async function financialGoal(userId: string, name: string, archived = false) {
  const [row] = await db
    .insert(schema.goals)
    .values({
      userId,
      name,
      icon: "piggy-bank",
      color: "cat-2",
      targetCents: 300_000,
      initialCents: 120_000,
      archivedAt: archived ? new Date() : null,
    })
    .returning({ id: schema.goals.id });
  return row.id;
}

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("../db/client");
  db = client.db;
  await migrate(db as never, { migrationsFolder: "drizzle" });
  schema = await import("../db/schema");
  const { ensureOwnerDefaults } = await import("../db/seed-defaults");
  await db.insert(schema.user).values([
    { id: "ana", name: "Ana", email: "ana@exemplo.com" },
    { id: "bruno", name: "Bruno", email: "bruno@exemplo.com" },
  ]);
  await ensureOwnerDefaults("ana");
  await ensureOwnerDefaults("bruno");
  d = {
    context: await import("./context"),
    goals: await import("./personal-goals"),
  };
  ana = await d.context.getUserContext("ana", { now: NOW });
  bruno = await d.context.getUserContext("bruno", { now: NOW });
  anaSaving = await financialGoal("ana", "Curso de inglês");
  anaArchivedSaving = await financialGoal("ana", "Antiga", true);
  brunoSaving = await financialGoal("bruno", "Viagem");
}, 120_000);

describe("create, edit and the limits", () => {
  it("creates with its steps in order, starting today, at the end", async () => {
    const a = await d.goals.createPersonalGoal(
      ana,
      input("  Tirar   a certificação ", {
        steps: ["Escolher", "  ", "Estudar  muito", "Fazer a prova"],
      }),
    );
    const b = await d.goals.createPersonalGoal(ana, input("Ler um livro"));
    expect(a.name).toBe("Tirar a certificação");
    const goal = await d.goals.getPersonalGoal(ana, a.id);
    expect(goal).toMatchObject({
      startedOn: TODAY,
      status: "active",
      progress: { done: 0, total: 3, ratio: 0 },
    });
    expect(goal?.steps.map((s) => [s.title, s.sortOrder])).toEqual([
      ["Escolher", 0],
      ["Estudar muito", 1],
      ["Fazer a prova", 2],
    ]);
    expect(goal?.next?.title).toBe("Escolher");
    const list = await d.goals.listPersonalGoals(ana);
    expect(list.map((g) => g.id)).toEqual([a.id, b.id]);
  });

  it("validates name, area, deadline and steps", async () => {
    await expect(d.goals.createPersonalGoal(ana, input("   "))).rejects.toThrow(
      d.goals.PERSONAL_GOAL_NAME_EMPTY,
    );
    await expect(
      d.goals.createPersonalGoal(ana, input("x".repeat(61))),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_NAME_LONG);
    await expect(
      d.goals.createPersonalGoal(ana, {
        ...input("Área"),
        area: "finance" as never,
      }),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_AREA_INVALID);
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Ontem", { deadline: "2026-10-13" }),
      ),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_DEADLINE_PAST);
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Longe", { deadline: "2036-10-15" }),
      ),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_DEADLINE_FAR);
    await d.goals.deletePersonalGoal(
      ana,
      (
        await d.goals.createPersonalGoal(
          ana,
          input("Dez anos", { deadline: "2036-10-14" }),
        )
      ).id,
    );
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Muitas", {
          steps: Array.from({ length: 31 }, (_, i) => `E${i}`),
        }),
      ),
    ).rejects.toThrow(d.goals.STEP_LIMIT);
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Longa", { steps: ["x".repeat(81)] }),
      ),
    ).rejects.toThrow(d.goals.STEP_LONG);
  });

  it("keeps an overdue deadline that was not changed", async () => {
    const { eq } = await import("drizzle-orm");
    const goal = await d.goals.createPersonalGoal(
      ana,
      input("Vencida", { deadline: TODAY }),
    );
    await db
      .update(schema.personalGoals)
      .set({ deadline: "2026-10-01" })
      .where(eq(schema.personalGoals.id, goal.id));
    await d.goals.updatePersonalGoal(ana, goal.id, {
      name: "Vencida, renomeada",
      area: "health",
      deadline: "2026-10-01",
      financialGoalId: null,
    });
    await expect(
      d.goals.updatePersonalGoal(ana, goal.id, {
        name: "Vencida",
        area: "health",
        deadline: "2026-10-02",
        financialGoalId: null,
      }),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_DEADLINE_PAST);
    expect(await d.goals.getPersonalGoal(ana, goal.id)).toMatchObject({
      name: "Vencida, renomeada",
      area: "health",
      deadline: "2026-10-01",
    });
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("allows 20 active; done and archived free a place; reopen and restore check it again", async () => {
    await wipe("bruno");
    const ids: string[] = [];
    for (let i = 1; i <= 20; i++) {
      ids.push(
        (await d.goals.createPersonalGoal(bruno, input(`Meta ${i}`))).id,
      );
    }
    await expect(
      d.goals.createPersonalGoal(bruno, input("Meta 21")),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_LIMIT);
    await d.goals.completePersonalGoal(bruno, ids[0]);
    await d.goals.archivePersonalGoal(bruno, ids[1]);
    const a = await d.goals.createPersonalGoal(bruno, input("Meta 21"));
    const b = await d.goals.createPersonalGoal(bruno, input("Meta 22"));
    await expect(d.goals.reopenPersonalGoal(bruno, ids[0])).rejects.toThrow(
      d.goals.PERSONAL_GOAL_LIMIT,
    );
    await expect(d.goals.restorePersonalGoal(bruno, ids[1])).rejects.toThrow(
      d.goals.PERSONAL_GOAL_LIMIT,
    );
    await d.goals.deletePersonalGoal(bruno, a.id);
    await d.goals.deletePersonalGoal(bruno, b.id);
    await d.goals.reopenPersonalGoal(bruno, ids[0]);
    await d.goals.restorePersonalGoal(bruno, ids[1]);
    const overview = await d.goals.personalGoalsOverview(bruno);
    expect(overview.active.slice(-2).map((g) => g.id)).toEqual([
      ids[0],
      ids[1],
    ]);
    expect(overview.limitReached).toBe(true);
    await wipe("bruno");
  });
});

describe("the financial goal", () => {
  it("links an active one of the person and shows its progress", async () => {
    const goal = await d.goals.createPersonalGoal(
      ana,
      input("Curso de inglês", { financialGoalId: anaSaving }),
    );
    const detail = await d.goals.personalGoalDetail(ana, goal.id);
    const { getGoal } = await import("./goals");
    const financial = await getGoal(ana, anaSaving);
    expect(detail?.financial).toMatchObject({
      id: anaSaving,
      name: "Curso de inglês",
      targetCents: 300_000,
      currentCents: financial?.currentCents,
      progress: financial?.progress,
      archived: false,
    });
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("refuses an archived one as a new link, but keeps one archived later", async () => {
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Antiga", { financialGoalId: anaArchivedSaving }),
      ),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_FINANCIAL_NOT_FOUND);
    const { eq } = await import("drizzle-orm");
    const later = await financialGoal("ana", "Arquivada depois");
    const goal = await d.goals.createPersonalGoal(
      ana,
      input("Ligada", { financialGoalId: later }),
    );
    await db
      .update(schema.goals)
      .set({ archivedAt: new Date() })
      .where(eq(schema.goals.id, later));
    await d.goals.updatePersonalGoal(ana, goal.id, {
      name: "Ligada ainda",
      area: "studies",
      deadline: null,
      financialGoalId: later,
    });
    expect(
      (await d.goals.personalGoalDetail(ana, goal.id))?.financial?.archived,
    ).toBe(true);
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("refuses someone else's, without saying it exists", async () => {
    await expect(
      d.goals.createPersonalGoal(
        ana,
        input("Do Bruno", { financialGoalId: brunoSaving }),
      ),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_FINANCIAL_NOT_FOUND);
  });

  it("the composite foreign key refuses Ana's financial goal on Bruno's row", async () => {
    await expect(
      db.insert(schema.personalGoals).values({
        userId: "bruno",
        name: "Forçada",
        area: "other",
        startedOn: TODAY,
        financialGoalId: anaSaving,
      }),
    ).rejects.toThrow();
  });
});

describe("steps", () => {
  async function goalWithSteps(titles: string[]) {
    const { id } = await d.goals.createPersonalGoal(
      ana,
      input(`Etapas ${Math.random()}`, { steps: titles }),
    );
    const goal = await d.goals.getPersonalGoal(ana, id);
    if (!goal) throw new Error("missing");
    return goal;
  }

  it("marks as a desired state and counts the progress", async () => {
    const { eq } = await import("drizzle-orm");
    const goal = await goalWithSteps(["A", "B"]);
    const [a, b] = goal.steps;
    const first = await d.goals.setStepDone(ana, { id: a.id, done: true });
    expect(first).toEqual({
      id: a.id,
      done: true,
      progress: { done: 1, total: 2 },
      allDone: false,
    });
    const [before] = await db
      .select({ doneAt: schema.personalGoalSteps.doneAt })
      .from(schema.personalGoalSteps)
      .where(eq(schema.personalGoalSteps.id, a.id));
    await d.goals.setStepDone(ana, { id: a.id, done: true });
    const [after] = await db
      .select({ doneAt: schema.personalGoalSteps.doneAt })
      .from(schema.personalGoalSteps)
      .where(eq(schema.personalGoalSteps.id, a.id));
    expect(after.doneAt).toEqual(before.doneAt);
    await d.goals.setStepDone(ana, { id: b.id, done: false });
    const last = await d.goals.setStepDone(ana, { id: b.id, done: true });
    expect(last.allDone).toBe(true);
    expect((await d.goals.getPersonalGoal(ana, goal.id))?.next).toBeNull();
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("allows 30 steps", async () => {
    const goal = await goalWithSteps(
      Array.from({ length: 29 }, (_, i) => `Etapa ${i}`),
    );
    await d.goals.addStep(ana, { goalId: goal.id, title: "Trigésima" });
    await expect(
      d.goals.addStep(ana, { goalId: goal.id, title: "Demais" }),
    ).rejects.toThrow(d.goals.STEP_LIMIT);
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("deletes a step and puts it back in the same place", async () => {
    const goal = await goalWithSteps(["A", "B", "C"]);
    const removed = await d.goals.deleteStep(ana, { id: goal.steps[1].id });
    expect(removed).toEqual({ title: "B", sortOrder: 1, goalId: goal.id });
    let current = await d.goals.getPersonalGoal(ana, goal.id);
    expect(current?.steps.map((s) => [s.title, s.sortOrder])).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
    await d.goals.addStep(ana, {
      goalId: goal.id,
      title: removed.title,
      position: removed.sortOrder,
    });
    current = await d.goals.getPersonalGoal(ana, goal.id);
    expect(current?.steps.map((s) => [s.title, s.sortOrder])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 2],
    ]);
    await d.goals.renameStep(ana, { id: goal.steps[0].id, title: " A1 " });
    expect((await d.goals.getPersonalGoal(ana, goal.id))?.steps[0].title).toBe(
      "A1",
    );
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("reorders only with exactly the goal's steps", async () => {
    const goal = await goalWithSteps(["A", "B", "C"]);
    const [a, b, c] = goal.steps.map((s) => s.id);
    await expect(
      d.goals.reorderSteps(ana, { goalId: goal.id, ids: [c, a] }),
    ).rejects.toThrow(d.goals.STEP_ORDER_CHANGED);
    await d.goals.reorderSteps(ana, { goalId: goal.id, ids: [c, a, b] });
    expect(
      (await d.goals.getPersonalGoal(ana, goal.id))?.steps.map((s) => s.title),
    ).toEqual(["C", "A", "B"]);
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("refuses changing the steps of a done or archived goal", async () => {
    const goal = await goalWithSteps(["A"]);
    const step = goal.steps[0].id;
    const first = await d.goals.completePersonalGoal(ana, goal.id);
    expect(first.alreadyDone).toBe(false);
    expect((await d.goals.completePersonalGoal(ana, goal.id)).alreadyDone).toBe(
      true,
    );
    for (const attempt of [
      () => d.goals.setStepDone(ana, { id: step, done: true }),
      () => d.goals.addStep(ana, { goalId: goal.id, title: "X" }),
      () => d.goals.renameStep(ana, { id: step, title: "X" }),
      () => d.goals.deleteStep(ana, { id: step }),
      () => d.goals.reorderSteps(ana, { goalId: goal.id, ids: [step] }),
    ]) {
      await expect(attempt()).rejects.toThrow(d.goals.PERSONAL_GOAL_NOT_ACTIVE);
    }
    await d.goals.reopenPersonalGoal(ana, goal.id);
    await d.goals.archivePersonalGoal(ana, goal.id);
    await expect(
      d.goals.setStepDone(ana, { id: step, done: true }),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_NOT_ACTIVE);
    await expect(d.goals.completePersonalGoal(ana, goal.id)).rejects.toThrow(
      d.goals.PERSONAL_GOAL_NOT_ACTIVE,
    );
    await d.goals.deletePersonalGoal(ana, goal.id);
  });

  it("deleting a goal deletes its steps", async () => {
    const { eq } = await import("drizzle-orm");
    const goal = await goalWithSteps(["A", "B"]);
    await d.goals.deletePersonalGoal(ana, goal.id);
    const rows = await db
      .select()
      .from(schema.personalGoalSteps)
      .where(eq(schema.personalGoalSteps.goalId, goal.id));
    expect(rows).toEqual([]);
  });
});

describe("order and hub", () => {
  it("reorders only with exactly the active goals", async () => {
    await wipe("ana");
    const a = await d.goals.createPersonalGoal(ana, input("A"));
    const b = await d.goals.createPersonalGoal(ana, input("B"));
    const done = await d.goals.createPersonalGoal(ana, input("Feita"));
    await d.goals.completePersonalGoal(ana, done.id);
    await expect(
      d.goals.reorderPersonalGoals(ana, [b.id, a.id, done.id]),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_ORDER_CHANGED);
    await d.goals.reorderPersonalGoals(ana, [b.id, a.id]);
    const overview = await d.goals.personalGoalsOverview(ana);
    expect(overview.active.map((g) => g.name)).toEqual(["B", "A"]);
    expect(overview.done.map((g) => g.name)).toEqual(["Feita"]);
  });

  it("the hub matches the pure order", async () => {
    await wipe("ana");
    await d.goals.createPersonalGoal(ana, input("Sem prazo"));
    await d.goals.createPersonalGoal(
      ana,
      input("Longe", { deadline: "2027-01-01" }),
    );
    await d.goals.createPersonalGoal(
      ana,
      input("Perto", { deadline: "2026-10-20" }),
    );
    await d.goals.createPersonalGoal(ana, input("Outra sem prazo"));
    const hub = await d.goals.personalGoalsHub(ana);
    expect(hub.goals.map((g) => g.name)).toEqual([
      "Perto",
      "Longe",
      "Sem prazo",
    ]);
    expect(hub).toMatchObject({ activeCount: 4, doneCount: 0, total: 4 });
    await wipe("ana");
  });
});

describe("isolation", () => {
  it("Bruno cannot read or change Ana's goals or steps", async () => {
    const goal = await d.goals.createPersonalGoal(
      ana,
      input("Meta secreta da Ana", { steps: ["Etapa secreta"] }),
    );
    const step = (await d.goals.getPersonalGoal(ana, goal.id))?.steps[0].id;
    if (!step) throw new Error("missing");
    expect(await d.goals.getPersonalGoal(bruno, goal.id)).toBeNull();
    expect(await d.goals.personalGoalDetail(bruno, goal.id)).toBeNull();
    const fields = {
      name: "X",
      area: "other" as const,
      deadline: null,
      financialGoalId: null,
    };
    const notFound = d.goals.PERSONAL_GOAL_NOT_FOUND;
    await expect(
      d.goals.updatePersonalGoal(bruno, goal.id, fields),
    ).rejects.toThrow(notFound);
    for (const attempt of [
      () => d.goals.completePersonalGoal(bruno, goal.id),
      () => d.goals.reopenPersonalGoal(bruno, goal.id),
      () => d.goals.archivePersonalGoal(bruno, goal.id),
      () => d.goals.restorePersonalGoal(bruno, goal.id),
      () => d.goals.deletePersonalGoal(bruno, goal.id),
      () => d.goals.addStep(bruno, { goalId: goal.id, title: "X" }),
      () => d.goals.reorderSteps(bruno, { goalId: goal.id, ids: [step] }),
    ]) {
      await expect(attempt()).rejects.toThrow(notFound);
    }
    for (const attempt of [
      () => d.goals.setStepDone(bruno, { id: step, done: true }),
      () => d.goals.renameStep(bruno, { id: step, title: "X" }),
      () => d.goals.deleteStep(bruno, { id: step }),
    ]) {
      await expect(attempt()).rejects.toThrow(d.goals.STEP_NOT_FOUND);
    }
    await expect(
      d.goals.reorderPersonalGoals(bruno, [goal.id]),
    ).rejects.toThrow(d.goals.PERSONAL_GOAL_ORDER_CHANGED);
    const after = await d.goals.getPersonalGoal(ana, goal.id);
    expect(after).toMatchObject({
      name: "Meta secreta da Ana",
      status: "active",
      progress: { done: 0, total: 1 },
    });
    expect(after?.steps[0].title).toBe("Etapa secreta");
  });

  it("the composite foreign key refuses Bruno's step on Ana's goal", async () => {
    const goal = await d.goals.createPersonalGoal(ana, input("Da Ana"));
    await expect(
      db.insert(schema.personalGoalSteps).values({
        userId: "bruno",
        goalId: goal.id,
        title: "Intrusa",
      }),
    ).rejects.toThrow();
  });
});

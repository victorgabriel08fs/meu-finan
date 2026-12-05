// The personal goals' Server Actions against a real (in-memory) Postgres:
// the flag assistente_pessoal refused on the server, a per-person override
// lets them through, the input is validated in pt-BR and the goal is always
// the signed-in person's.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  refresh,
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
}));
const signedIn = vi.hoisted(() => ({ id: "ana" }));
vi.mock("@/server/dal", () => ({
  requireUser: async () => ({
    id: signedIn.id,
    name: signedIn.id,
    email: `${signedIn.id}@exemplo.com`,
    role: "user",
  }),
  getAdmin: async () => null,
  getSession: async () => null,
}));
process.env.DATABASE_URL = "pglite:memory";

import {
  ASSISTANT_CONSENT_REQUIRED,
  ASSISTANT_CONSENT_VERSION,
} from "@/lib/legal/assistant-consent";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  actions: typeof import("./actions/personal-goals");
  context: typeof import("./domain/context");
  goals: typeof import("./domain/personal-goals");
};
let m: Modules;

const OFF = "O Assistente não está disponível.";
const valid = {
  name: "Tirar a certificação",
  area: "professional",
  deadline: null,
  financialGoalId: null,
} as const;

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  const { ensureOwnerDefaults } = await import("./db/seed-defaults");
  await client.db.insert(schema.user).values([
    { id: "ana", name: "Ana", email: "ana@exemplo.com" },
    { id: "bruno", name: "Bruno", email: "bruno@exemplo.com" },
  ]);
  for (const id of ["ana", "bruno"]) await ensureOwnerDefaults(id);
  m = {
    db: client.db,
    schema,
    actions: await import("./actions/personal-goals"),
    context: await import("./domain/context"),
    goals: await import("./domain/personal-goals"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.personalGoals);
  await m.db
    .insert(m.schema.featureFlagOverrides)
    .values({ userId: "ana", key: "assistente_pessoal", enabled: true });
  // Both consented (the gate's own cases remove or age it).
  await m.db.delete(m.schema.assistantConsents);
  await m.db.insert(m.schema.assistantConsents).values(
    ["ana", "bruno"].map((userId) => ({
      userId,
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: new Date(),
    })),
  );
});

describe("personal goal actions", () => {
  it("refuse with the flag but no current consent, changing nothing", async () => {
    await m.db.delete(m.schema.assistantConsents);
    expect(
      (await m.actions.createPersonalGoalAction({ ...valid, steps: [] }))
        ?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    // A consent to an older text asks again too.
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect(
      (await m.actions.createPersonalGoalAction({ ...valid, steps: [] }))
        ?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    expect(
      (await m.goals.personalGoalsHub(await m.context.getUserContext("ana")))
        .total,
    ).toBe(0);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuse without the flag (off by default), changing nothing", async () => {
    signedIn.id = "bruno";
    const ctx = await m.context.getUserContext("bruno");
    expect(
      (await m.actions.createPersonalGoalAction({ ...valid, steps: [] }))
        ?.serverError,
    ).toBe(OFF);
    const ana = await m.context.getUserContext("ana");
    const own = await m.goals.createPersonalGoal(ana, {
      ...valid,
      steps: ["Estudar"],
    });
    const step = (await m.goals.getPersonalGoal(ana, own.id))?.steps[0].id;
    if (!step) throw new Error("missing");
    for (const result of [
      await m.actions.updatePersonalGoalAction({ id: own.id, ...valid }),
      await m.actions.completePersonalGoalAction({ id: own.id }),
      await m.actions.reopenPersonalGoalAction({ id: own.id }),
      await m.actions.archivePersonalGoalAction({ id: own.id }),
      await m.actions.restorePersonalGoalAction({ id: own.id }),
      await m.actions.deletePersonalGoalAction({ id: own.id }),
      await m.actions.reorderPersonalGoalsAction({ ids: [] }),
      await m.actions.addStepAction({ goalId: own.id, title: "X" }),
      await m.actions.renameStepAction({ id: step, title: "X" }),
      await m.actions.deleteStepAction({ id: step }),
      await m.actions.setStepDoneAction({ id: step, done: true }),
      await m.actions.reorderStepsAction({ goalId: own.id, ids: [step] }),
    ]) {
      expect(result?.serverError).toBe(OFF);
    }
    expect(await m.goals.listPersonalGoals(ctx)).toEqual([]);
    expect(await m.goals.getPersonalGoal(ana, own.id)).toMatchObject({
      status: "active",
      progress: { done: 0, total: 1 },
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("run the whole cycle on the signed-in person's goals with the flag on", async () => {
    const ctx = await m.context.getUserContext("ana");
    const created = await m.actions.createPersonalGoalAction({
      ...valid,
      name: "  Tirar a certificação ",
      steps: ["Escolher", "Estudar"],
    });
    const id = created?.data?.id ?? "";
    expect(created?.data?.name).toBe("Tirar a certificação");
    const added = await m.actions.addStepAction({
      goalId: id,
      title: "Fazer a prova",
    });
    const goal = await m.goals.getPersonalGoal(ctx, id);
    const [a, b, c] = goal?.steps.map((s) => s.id) ?? [];
    expect(c).toBe(added?.data?.id);
    expect(
      (await m.actions.renameStepAction({ id: b, title: "Estudar muito" }))
        ?.data,
    ).toEqual({ title: "Estudar muito" });
    expect(
      (await m.actions.reorderStepsAction({ goalId: id, ids: [b, a, c] }))
        ?.serverError,
    ).toBeUndefined();
    expect(
      (await m.actions.setStepDoneAction({ id: a, done: true }))?.data,
    ).toEqual({
      id: a,
      done: true,
      progress: { done: 1, total: 3 },
      allDone: false,
    });
    expect((await m.actions.deleteStepAction({ id: c }))?.data).toEqual({
      title: "Fazer a prova",
      sortOrder: 2,
      goalId: id,
    });
    expect(
      (
        await m.actions.updatePersonalGoalAction({
          id,
          ...valid,
          area: "studies",
        })
      )?.data,
    ).toEqual({ id, name: valid.name });
    expect((await m.actions.completePersonalGoalAction({ id }))?.data).toEqual({
      name: valid.name,
      alreadyDone: false,
    });
    expect((await m.actions.reopenPersonalGoalAction({ id }))?.data).toEqual({
      name: valid.name,
    });
    expect(
      (await m.actions.reorderPersonalGoalsAction({ ids: [id] }))?.serverError,
    ).toBeUndefined();
    expect((await m.actions.archivePersonalGoalAction({ id }))?.data).toEqual({
      name: valid.name,
    });
    expect((await m.actions.restorePersonalGoalAction({ id }))?.data).toEqual({
      name: valid.name,
    });
    expect((await m.actions.deletePersonalGoalAction({ id }))?.data).toEqual({
      name: valid.name,
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("never touch another person's goal: the domain answers not found", async () => {
    const ana = await m.context.getUserContext("ana");
    const own = await m.goals.createPersonalGoal(ana, {
      ...valid,
      steps: ["Estudar"],
    });
    const step = (await m.goals.getPersonalGoal(ana, own.id))?.steps[0].id;
    if (!step) throw new Error("missing");
    await m.db
      .insert(m.schema.featureFlagOverrides)
      .values({ userId: "bruno", key: "assistente_pessoal", enabled: true });
    signedIn.id = "bruno";
    expect(
      (await m.actions.archivePersonalGoalAction({ id: own.id }))?.serverError,
    ).toBe(m.goals.PERSONAL_GOAL_NOT_FOUND);
    expect(
      (await m.actions.setStepDoneAction({ id: step, done: true }))
        ?.serverError,
    ).toBe(m.goals.STEP_NOT_FOUND);
    expect(await m.goals.getPersonalGoal(ana, own.id)).toMatchObject({
      status: "active",
      progress: { done: 0, total: 1 },
    });
  });

  it("validate the input with the messages in pt-BR", async () => {
    const fields = async (input: Record<string, unknown>) =>
      (
        await m.actions.createPersonalGoalAction(
          input as Parameters<typeof m.actions.createPersonalGoalAction>[0],
        )
      )?.validationErrors?.fieldErrors;
    expect((await fields({ ...valid, name: "   " }))?.name?.[0]).toBe(
      m.goals.PERSONAL_GOAL_NAME_EMPTY,
    );
    expect((await fields({ ...valid, name: "x".repeat(61) }))?.name?.[0]).toBe(
      m.goals.PERSONAL_GOAL_NAME_LONG,
    );
    expect((await fields({ ...valid, area: "finance" }))?.area?.[0]).toBe(
      m.goals.PERSONAL_GOAL_AREA_INVALID,
    );
    expect(
      (await fields({ ...valid, deadline: "2026-13-01" }))?.deadline,
    ).toBeDefined();
    expect(
      (await fields({ ...valid, financialGoalId: "nao-e-uuid" }))
        ?.financialGoalId,
    ).toBeDefined();
    expect(
      (
        await fields({
          ...valid,
          steps: Array.from({ length: 31 }, (_, i) => `E${i}`),
        })
      )?.steps?.[0],
    ).toBe(m.goals.STEP_LIMIT);
    expect(await fields({ ...valid, steps: ["x".repeat(81)] })).toBeDefined();
    const noDone = await m.actions.setStepDoneAction({
      id: "0190a000-0000-7000-8000-000000000001",
    } as never);
    expect(noDone?.validationErrors).toBeDefined();
    const title = await m.actions.addStepAction({
      goalId: "0190a000-0000-7000-8000-000000000001",
      title: " ",
    });
    expect(title?.validationErrors?.fieldErrors?.title?.[0]).toBe(
      m.goals.STEP_EMPTY,
    );
  });
});

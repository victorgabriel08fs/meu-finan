// The habits' Server Actions against a real (in-memory) Postgres: the flag
// assistente_pessoal refused on the server, a per-person override lets them
// through, the input is validated in pt-BR and the habit is always the
// signed-in person's.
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
  actions: typeof import("./actions/habits");
  context: typeof import("./domain/context");
  habits: typeof import("./domain/habits");
};
let m: Modules;

const OFF = "O Assistente não está disponível.";
const valid = {
  name: "Treinar",
  icon: "dumbbell",
  color: "cat-6",
  frequency: { kind: "daily" },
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
    actions: await import("./actions/habits"),
    context: await import("./domain/context"),
    habits: await import("./domain/habits"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.habits);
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

describe("habit actions", () => {
  it("refuse with the flag but no current consent, changing nothing", async () => {
    await m.db.delete(m.schema.assistantConsents);
    expect((await m.actions.createHabitAction(valid))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
    // A consent to an older text asks again too.
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect((await m.actions.createHabitAction(valid))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
    expect(
      await m.habits.listHabits(await m.context.getUserContext("ana"), {
        archived: false,
      }),
    ).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuse without the flag (off by default), changing nothing", async () => {
    signedIn.id = "bruno";
    const ctx = await m.context.getUserContext("bruno");
    const created = await m.actions.createHabitAction(valid);
    expect(created?.serverError).toBe(OFF);
    const ana = await m.context.getUserContext("ana");
    const own = await m.habits.createHabit(ana, valid);
    for (const result of [
      await m.actions.updateHabitAction({ id: own.id, ...valid }),
      await m.actions.archiveHabitAction({ id: own.id }),
      await m.actions.restoreHabitAction({ id: own.id }),
      await m.actions.deleteHabitAction({ id: own.id }),
      await m.actions.reorderHabitsAction({ ids: [] }),
      await m.actions.setHabitCheckAction({
        habitId: own.id,
        day: ctx.todayIso,
        done: true,
      }),
    ]) {
      expect(result?.serverError).toBe(OFF);
    }
    expect(await m.habits.listHabits(ctx, { archived: false })).toEqual([]);
    expect(await m.habits.getHabit(ana, own.id)).not.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("run the whole cycle on the signed-in person's habits with the flag on", async () => {
    const ctx = await m.context.getUserContext("ana");
    const created = await m.actions.createHabitAction({
      ...valid,
      name: "  Treinar ",
    });
    const id = created?.data?.id ?? "";
    expect(created?.data?.name).toBe("Treinar");
    const marked = await m.actions.setHabitCheckAction({
      habitId: id,
      day: ctx.todayIso,
      done: true,
    });
    expect(marked?.data).toEqual({
      habitId: id,
      day: ctx.todayIso,
      done: true,
    });
    const edited = await m.actions.updateHabitAction({
      id,
      ...valid,
      name: "Correr",
      frequency: { kind: "weekdays", days: [1, 1, 3] },
    });
    expect(edited?.data?.name).toBe("Correr");
    expect((await m.habits.getHabit(ctx, id))?.frequency).toEqual({
      kind: "weekdays",
      days: [1, 3],
    });
    expect((await m.actions.archiveHabitAction({ id }))?.data).toEqual({
      name: "Correr",
    });
    expect((await m.actions.restoreHabitAction({ id }))?.data).toEqual({
      name: "Correr",
    });
    expect(
      (await m.actions.reorderHabitsAction({ ids: [id] }))?.serverError,
    ).toBeUndefined();
    expect((await m.actions.deleteHabitAction({ id }))?.data).toEqual({
      name: "Correr",
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("never touch another person's habit: the domain answers not found", async () => {
    const ana = await m.context.getUserContext("ana");
    const own = await m.habits.createHabit(ana, valid);
    await m.db
      .insert(m.schema.featureFlagOverrides)
      .values({ userId: "bruno", key: "assistente_pessoal", enabled: true });
    signedIn.id = "bruno";
    const ctx = await m.context.getUserContext("bruno");
    const notFound = m.habits.HABIT_NOT_FOUND;
    expect(
      (await m.actions.archiveHabitAction({ id: own.id }))?.serverError,
    ).toBe(notFound);
    expect(
      (await m.actions.deleteHabitAction({ id: own.id }))?.serverError,
    ).toBe(notFound);
    expect(
      (
        await m.actions.setHabitCheckAction({
          habitId: own.id,
          day: ctx.todayIso,
          done: true,
        })
      )?.serverError,
    ).toBe(notFound);
    expect(await m.habits.getHabit(ana, own.id)).toMatchObject({
      archived: false,
    });
  });

  it("save the reminder hour only among the offered ones, and only with consent", async () => {
    const created = await m.actions.createHabitAction({
      ...valid,
      reminderHour: 19,
    });
    const id = created?.data?.id ?? "";
    const ana = await m.context.getUserContext("ana");
    expect((await m.habits.getHabit(ana, id))?.reminderHour).toBe(19);
    const bad = await m.actions.updateHabitAction({
      id,
      ...valid,
      reminderHour: 15 as never,
    });
    expect(bad?.validationErrors?.fieldErrors?.reminderHour?.[0]).toBe(
      m.habits.HABIT_REMINDER_HOUR_INVALID,
    );
    expect(
      (await m.actions.updateHabitAction({ id, ...valid, reminderHour: null }))
        ?.data,
    ).toBeDefined();
    expect((await m.habits.getHabit(ana, id))?.reminderHour).toBeNull();
    await m.db.delete(m.schema.assistantConsents);
    expect(
      (await m.actions.updateHabitAction({ id, ...valid, reminderHour: 20 }))
        ?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    expect((await m.habits.getHabit(ana, id))?.reminderHour).toBeNull();
  });

  it("validate the input with the messages in pt-BR", async () => {
    const fields = async (input: Record<string, unknown>) =>
      (
        await m.actions.createHabitAction(
          input as Parameters<typeof m.actions.createHabitAction>[0],
        )
      )?.validationErrors;
    expect(
      (await fields({ ...valid, name: "   " }))?.fieldErrors?.name?.[0],
    ).toBe(m.habits.HABIT_NAME_EMPTY);
    expect(
      (await fields({ ...valid, name: "x".repeat(41) }))?.fieldErrors
        ?.name?.[0],
    ).toBe(m.habits.HABIT_NAME_LONG);
    expect(
      (await fields({ ...valid, icon: "skull" }))?.fieldErrors?.icon?.[0],
    ).toBe(m.habits.HABIT_ICON_INVALID);
    expect(
      (await fields({ ...valid, color: "neutral" }))?.fieldErrors?.color?.[0],
    ).toBe(m.habits.HABIT_COLOR_INVALID);
    expect(
      await fields({ ...valid, frequency: { kind: "weekdays", days: [] } }),
    ).toBeDefined();
    expect(
      await fields({ ...valid, frequency: { kind: "weekly", times: 7 } }),
    ).toBeDefined();
    const badId = await m.actions.archiveHabitAction({ id: "nao-e-uuid" });
    expect(badId?.validationErrors).toBeDefined();
    const noDone = await m.actions.setHabitCheckAction({
      habitId: "0190a000-0000-7000-8000-000000000001",
      day: "2026-10-14",
    } as never);
    expect(noDone?.validationErrors).toBeDefined();
  });
});

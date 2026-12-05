// The weekly review's Server Action against a real (in-memory) Postgres: the
// flag assistente_pessoal refused on the server, a per-person override lets
// it through, the input is validated in pt-BR and the focus is always the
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
  actions: typeof import("./actions/weekly-review");
  context: typeof import("./domain/context");
  review: typeof import("./domain/weekly-review");
  week: typeof import("@/lib/weekly-review/week");
};
let m: Modules;

const OFF = "O Assistente não está disponível.";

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
    actions: await import("./actions/weekly-review"),
    context: await import("./domain/context"),
    review: await import("./domain/weekly-review"),
    week: await import("@/lib/weekly-review/week"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.weeklyFocus);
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

describe("weekly review actions", () => {
  it("refuse with the flag but no current consent, changing nothing", async () => {
    await m.db.delete(m.schema.assistantConsents);
    expect(
      (
        await m.actions.saveWeeklyFocusAction({
          weekStart: m.week.currentWeekStart(
            (
              await m.context.getUserContext("ana")
            ).todayIso,
          ),
          focus: "Foco",
        })
      )?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    // A consent to an older text asks again too.
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect(
      (
        await m.actions.saveWeeklyFocusAction({
          weekStart: m.week.currentWeekStart(
            (
              await m.context.getUserContext("ana")
            ).todayIso,
          ),
          focus: "Foco",
        })
      )?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    expect(
      (await m.review.weeklyFocusHub(await m.context.getUserContext("ana")))
        .current,
    ).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuse without the flag, changing nothing", async () => {
    signedIn.id = "bruno";
    const ctx = await m.context.getUserContext("bruno");
    const weekStart = m.week.currentWeekStart(ctx.todayIso);
    const result = await m.actions.saveWeeklyFocusAction({
      weekStart,
      focus: "Foco do Bruno",
    });
    expect(result?.serverError).toBe(OFF);
    expect((await m.review.weeklyFocusHub(ctx)).current).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("save and remove the signed-in person's focus, refreshing", async () => {
    const ctx = await m.context.getUserContext("ana");
    const weekStart = m.week.currentWeekStart(ctx.todayIso);
    const saved = await m.actions.saveWeeklyFocusAction({
      weekStart,
      focus: " Dormir cedo ",
    });
    expect(saved?.data).toEqual({ focus: "Dormir cedo", previous: null });
    expect(refresh).toHaveBeenCalledTimes(1);
    const removed = await m.actions.saveWeeklyFocusAction({
      weekStart,
      focus: "",
    });
    expect(removed?.data).toEqual({ focus: null, previous: "Dormir cedo" });
    const bruno = await m.context.getUserContext("bruno");
    expect((await m.review.weeklyFocusHub(bruno)).current).toBeNull();
  });

  it("validate the input in pt-BR", async () => {
    const ctx = await m.context.getUserContext("ana");
    const weekStart = m.week.currentWeekStart(ctx.todayIso);
    const bad = await m.actions.saveWeeklyFocusAction({
      weekStart: "2026-13-01",
      focus: "x",
    });
    expect(bad?.validationErrors?.fieldErrors?.weekStart).toEqual([
      "Data inválida.",
    ]);
    const long = await m.actions.saveWeeklyFocusAction({
      weekStart,
      focus: "a".repeat(141),
    });
    expect(long?.validationErrors?.fieldErrors?.focus).toEqual([
      "Use até 140 caracteres.",
    ]);
    const closed = await m.actions.saveWeeklyFocusAction({
      weekStart: m.week.shiftWeek(weekStart, -1),
      focus: "x",
    });
    expect(closed?.serverError).toBe(m.review.WEEKLY_FOCUS_CLOSED);
    expect(refresh).not.toHaveBeenCalled();
  });
});

// The Assistente's Server Actions against a real (in-memory) Postgres: the
// flag assistente_pessoal refused on the server, a per-person override lets
// them through, and the entry is always the signed-in person's.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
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
  actions: typeof import("./actions/assistant");
  context: typeof import("./domain/context");
  mood: typeof import("./domain/mood");
};
let m: Modules;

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
    actions: await import("./actions/assistant"),
    context: await import("./domain/context"),
    mood: await import("./domain/mood"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.moodEntries);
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

async function today(userId: string) {
  return (await m.context.getUserContext(userId)).todayIso;
}

describe("assistant actions", () => {
  it("refuse with the flag but no current consent, changing nothing", async () => {
    await m.db.delete(m.schema.assistantConsents);
    expect(
      (await m.actions.saveMoodAction({ day: await today("ana"), level: 3 }))
        ?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    // A consent to an older text asks again too.
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect(
      (await m.actions.saveMoodAction({ day: await today("ana"), level: 3 }))
        ?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    expect(
      await m.mood.getMoodEntry(
        await m.context.getUserContext("ana"),
        await today("ana"),
      ),
    ).toBeNull();
  });

  it("refuse without the flag (off by default)", async () => {
    signedIn.id = "bruno";
    const day = await today("bruno");
    const saved = await m.actions.saveMoodAction({ day, level: 3 });
    expect(saved?.serverError).toBe("O Assistente não está disponível.");
    const deleted = await m.actions.deleteMoodAction({ day });
    expect(deleted?.serverError).toBe("O Assistente não está disponível.");
  });

  it("save and delete the signed-in person's entry with the flag on", async () => {
    const day = await today("ana");
    const saved = await m.actions.saveMoodAction({
      day,
      level: 4,
      note: "bom",
    });
    expect(saved?.data).toEqual({ day, level: 4, note: "bom" });
    const ctx = await m.context.getUserContext("bruno");
    expect(await m.mood.getMoodEntry(ctx, day)).toBeNull();
    const deleted = await m.actions.deleteMoodAction({ day });
    expect(deleted?.data).toEqual({ day, level: 4, note: "bom" });
  });

  it("validate the level and the note's length", async () => {
    const day = await today("ana");
    const bad = await m.actions.saveMoodAction({ day, level: 0 });
    expect(bad?.validationErrors).toBeDefined();
    const long = await m.actions.saveMoodAction({
      day,
      level: 3,
      note: "x".repeat(141),
    });
    expect(long?.validationErrors?.fieldErrors?.note?.[0]).toBe(
      "Use até 140 caracteres.",
    );
  });
});

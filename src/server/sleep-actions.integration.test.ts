// The sleep's Server Actions against a real (in-memory) Postgres: the flag
// and the consent refused on the server, the input validated, the entry
// always the signed-in person's, and every write refreshes the router.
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
  actions: typeof import("./actions/sleep");
  context: typeof import("./domain/context");
  sleep: typeof import("./domain/sleep");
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
    actions: await import("./actions/sleep"),
    context: await import("./domain/context"),
    sleep: await import("./domain/sleep"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.sleepEntries);
  await m.db
    .insert(m.schema.featureFlagOverrides)
    .values({ userId: "ana", key: "assistente_pessoal", enabled: true });
  await m.db.delete(m.schema.assistantConsents);
  await m.db.insert(m.schema.assistantConsents).values(
    ["ana", "bruno"].map((userId) => ({
      userId,
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: new Date(),
    })),
  );
});

async function today() {
  return (await m.context.getUserContext("ana")).todayIso;
}

describe("sleep actions", () => {
  it("refuse without the flag", async () => {
    signedIn.id = "bruno";
    const result = await m.actions.saveSleepAction({
      day: await today(),
      minutes: 420,
      quality: 4,
      energy: 3,
    });
    expect(result?.serverError).toBe(OFF);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuse without a current consent (an older text included)", async () => {
    await m.db.delete(m.schema.assistantConsents);
    const input = { day: await today(), minutes: 420, quality: 4, energy: 3 };
    expect((await m.actions.saveSleepAction(input))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2026-12-05",
      grantedAt: new Date("2026-12-05T12:00:00Z"),
    });
    expect((await m.actions.saveSleepAction(input))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
  });

  it("validate the input", async () => {
    const day = await today();
    const half = await m.actions.saveSleepAction({
      day,
      minutes: 45,
      quality: 4,
      energy: 3,
    });
    expect(half?.validationErrors).toBeDefined();
    const level = await m.actions.saveSleepAction({
      day,
      minutes: 420,
      quality: 0,
      energy: 3,
    });
    expect(level?.validationErrors).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("save and delete the signed-in person's own day, refreshing", async () => {
    const day = await today();
    const saved = await m.actions.saveSleepAction({
      day,
      minutes: 450,
      quality: 4,
      energy: 5,
    });
    expect(saved?.data).toEqual({ day, minutes: 450, quality: 4, energy: 5 });
    expect(refresh).toHaveBeenCalledTimes(1);
    const ctx = await m.context.getUserContext("ana");
    expect(await m.sleep.getSleepEntry(ctx, day)).not.toBeNull();
    const deleted = await m.actions.deleteSleepAction({ day });
    expect(deleted?.data?.minutes).toBe(450);
    expect(await m.sleep.getSleepEntry(ctx, day)).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

// The Assistente's notices in Ajustes › Notificações against a real
// (in-memory) Postgres: the flag, a current consent and notificacoes_push
// checked on the server, only the offered hours, and the choice always the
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
import { DEFAULT_ASSISTANT_REMINDER_SETTINGS } from "@/lib/notifications/assistant";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  actions: typeof import("./actions/assistant-reminders");
  domain: typeof import("./domain/assistant-reminders");
};
let m: Modules;

const CHOICE = {
  weeklyReview: false,
  mood: { on: true, hour: 20 },
  habits: { on: true, hour: 19 },
  journal: { on: false, hour: 22 },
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
    actions: await import("./actions/assistant-reminders"),
    domain: await import("./domain/assistant-reminders"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.assistantReminders);
  await m.db.delete(m.schema.assistantConsents);
  await m.db.insert(m.schema.featureFlagOverrides).values(
    ["assistente_pessoal", "notificacoes_push"].map((key) => ({
      userId: "ana",
      key,
      enabled: true,
    })),
  );
  await m.db.insert(m.schema.assistantConsents).values(
    ["ana", "bruno"].map((userId) => ({
      userId,
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: new Date(),
    })),
  );
});

const save = (input: unknown) =>
  m.actions.saveAssistantRemindersAction(input as typeof CHOICE);

describe("saveAssistantRemindersAction", () => {
  it("saves the signed-in person's choice and refreshes", async () => {
    const result = await save(CHOICE);
    expect(result?.serverError).toBeUndefined();
    expect(await m.domain.getAssistantReminderSettings("ana")).toEqual(CHOICE);
    expect(await m.domain.getAssistantReminderSettings("bruno")).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuses without the flag, the consent or notificacoes_push, changing nothing", async () => {
    signedIn.id = "bruno";
    expect((await save(CHOICE))?.serverError).toBe(
      "O Assistente não está disponível.",
    );
    signedIn.id = "ana";
    await m.db.delete(m.schema.assistantConsents);
    expect((await save(CHOICE))?.serverError).toBe(ASSISTANT_CONSENT_REQUIRED);
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: new Date(),
    });
    await m.db.update(m.schema.featureFlagOverrides).set({ enabled: false });
    await m.db
      .insert(m.schema.featureFlagOverrides)
      .values({
        userId: "ana",
        key: "assistente_pessoal",
        enabled: true,
      })
      .onConflictDoUpdate({
        target: [
          m.schema.featureFlagOverrides.userId,
          m.schema.featureFlagOverrides.key,
        ],
        set: { enabled: true },
      });
    expect((await save(CHOICE))?.serverError).toBe(
      "As notificações não estão disponíveis.",
    );
    expect(await m.domain.getAssistantReminderSettings("ana")).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("accepts only the offered hours and nothing extra", async () => {
    for (const input of [
      { ...CHOICE, mood: { on: true, hour: 15 } },
      { ...CHOICE, journal: { on: true, hour: 23 } },
      { ...CHOICE, userId: "bruno" },
      { ...CHOICE, habits: { on: true } },
    ]) {
      const result = await save(input);
      expect(result?.validationErrors, JSON.stringify(input)).toBeDefined();
    }
    expect(await m.domain.getAssistantReminderSettings("ana")).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
  });
});

// The "Foi impulso" mark's Server Action against a real (in-memory)
// Postgres: the flag and the consent refused on the server, the input
// validated, the mark always the signed-in person's on their own expense, and
// every write refreshes the router.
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
  actions: typeof import("./actions/impulse");
  context: typeof import("./domain/context");
  impulse: typeof import("./domain/impulse");
};
let m: Modules;
const expenses: Record<string, string> = {};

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
    actions: await import("./actions/impulse"),
    context: await import("./domain/context"),
    impulse: await import("./domain/impulse"),
  };
  const { createAccount } = await import("./domain/accounts");
  for (const userId of ["ana", "bruno"]) {
    const accountId = await createAccount(userId, {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
    const [row] = await client.db
      .insert(schema.transactions)
      .values({
        userId,
        accountId,
        kind: "expense",
        amountCents: -2_000,
        description: "Lanche",
        occurredOn: "2026-10-01",
      })
      .returning({ id: schema.transactions.id });
    expenses[userId] = row?.id as string;
  }
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.impulseMarks);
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

async function marksOf(userId: string) {
  return m.impulse.impulseMarksOf(await m.context.getUserContext(userId));
}

describe("setImpulseMarkAction", () => {
  it("refuses without the flag", async () => {
    signedIn.id = "bruno";
    const result = await m.actions.setImpulseMarkAction({
      transactionId: expenses.bruno as string,
      impulse: true,
    });
    expect(result?.serverError).toBe(OFF);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuses without a current consent (an older text included)", async () => {
    await m.db.delete(m.schema.assistantConsents);
    const input = { transactionId: expenses.ana as string, impulse: true };
    expect((await m.actions.setImpulseMarkAction(input))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2026-12-06",
      grantedAt: new Date("2026-12-06T12:00:00Z"),
    });
    expect((await m.actions.setImpulseMarkAction(input))?.serverError).toBe(
      ASSISTANT_CONSENT_REQUIRED,
    );
  });

  it("validates the input", async () => {
    const result = await m.actions.setImpulseMarkAction({
      transactionId: "nao-e-um-id",
      impulse: true,
    });
    expect(result?.validationErrors).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("marks the signed-in person's own expense and refreshes", async () => {
    const result = await m.actions.setImpulseMarkAction({
      transactionId: expenses.ana as string,
      impulse: false,
    });
    expect(result?.data).toEqual({
      transactionId: expenses.ana,
      impulse: false,
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(await marksOf("ana")).toEqual(new Map([[expenses.ana, false]]));
  });

  it("never marks someone else's expense", async () => {
    const result = await m.actions.setImpulseMarkAction({
      transactionId: expenses.bruno as string,
      impulse: true,
    });
    expect(result?.serverError).toBe(m.impulse.IMPULSE_NOT_FOUND);
    expect(await marksOf("ana")).toEqual(new Map());
    expect(await marksOf("bruno")).toEqual(new Map());
  });
});

// The Diário's Server Actions against a real (in-memory) Postgres: the flag
// assistente_pessoal refused on the server, a per-person override lets them
// through, the input is validated in pt-BR, the page is always the signed-in
// person's, and only the writes refresh the router.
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
  actions: typeof import("./actions/journal");
  context: typeof import("./domain/context");
  journal: typeof import("./domain/journal");
  messages: typeof import("@/lib/journal/messages");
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
    actions: await import("./actions/journal"),
    context: await import("./domain/context"),
    journal: await import("./domain/journal"),
    messages: await import("@/lib/journal/messages"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.journalEntries);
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

describe("journal actions", () => {
  it("refuse with the flag but no current consent, changing nothing", async () => {
    await m.db.delete(m.schema.assistantConsents);
    expect(
      (
        await m.actions.saveJournalEntryAction({
          day: (await m.context.getUserContext("ana")).todayIso,
          revision: 0,
          body: "Texto",
          wentWell: null,
          worried: null,
          grateful: null,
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
        await m.actions.saveJournalEntryAction({
          day: (await m.context.getUserContext("ana")).todayIso,
          revision: 0,
          body: "Texto",
          wentWell: null,
          worried: null,
          grateful: null,
        })
      )?.serverError,
    ).toBe(ASSISTANT_CONSENT_REQUIRED);
    expect(
      await m.journal.getJournalEntry(
        await m.context.getUserContext("ana"),
        (await m.context.getUserContext("ana")).todayIso,
      ),
    ).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuse without the flag (off by default), changing nothing", async () => {
    signedIn.id = "bruno";
    const ctx = await m.context.getUserContext("bruno");
    const results = [
      await m.actions.saveJournalEntryAction({
        day: ctx.todayIso,
        revision: 0,
        body: "Texto do Bruno",
        wentWell: null,
        worried: null,
        grateful: null,
      }),
      await m.actions.deleteJournalEntryAction({ day: ctx.todayIso }),
      await m.actions.searchJournalAction({ q: "texto" }),
      await m.actions.moreJournalEntriesAction({ before: ctx.todayIso }),
    ];
    for (const result of results) expect(result?.serverError).toBe(OFF);
    expect(await m.journal.getJournalEntry(ctx, ctx.todayIso)).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("save, search, list and delete the signed-in person's page, refreshing only on writes", async () => {
    const ctx = await m.context.getUserContext("ana");
    const saved = await m.actions.saveJournalEntryAction({
      day: ctx.todayIso,
      revision: 0,
      body: "  Reunião longa hoje  ",
      wentWell: null,
      worried: "O prazo",
      grateful: null,
    });
    expect(saved?.data).toMatchObject({ revision: 1, deleted: false });
    expect(typeof saved?.data?.updatedAt).toBe("string");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect((await m.journal.getJournalEntry(ctx, ctx.todayIso))?.body).toBe(
      "Reunião longa hoje",
    );

    refresh.mockClear();
    const found = await m.actions.searchJournalAction({ q: "reuniao" });
    expect(found?.data?.hits.map((hit) => hit.day)).toEqual([ctx.todayIso]);
    const more = await m.actions.moreJournalEntriesAction({
      before: "2999-01-01",
    });
    expect(more?.serverError).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();

    const removed = await m.actions.deleteJournalEntryAction({
      day: ctx.todayIso,
    });
    expect(removed?.data).toMatchObject({
      day: ctx.todayIso,
      body: "Reunião longa hoje",
      worried: "O prazo",
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await m.journal.getJournalEntry(ctx, ctx.todayIso)).toBeNull();
    // Nothing left to delete: no page, no data.
    expect(
      (await m.actions.deleteJournalEntryAction({ day: ctx.todayIso }))?.data,
    ).toBeNull();
  });

  it("has no field for the person: the session decides whose page it is", async () => {
    await m.db
      .insert(m.schema.featureFlagOverrides)
      .values({ userId: "bruno", key: "assistente_pessoal", enabled: true });
    const ana = await m.context.getUserContext("ana");
    signedIn.id = "bruno";
    await m.actions.saveJournalEntryAction({
      day: ana.todayIso,
      revision: 0,
      body: "Do Bruno",
      wentWell: null,
      worried: null,
      grateful: null,
      // A forged id is not part of the schema and is dropped.
      userId: "ana",
    } as never);
    const rows = await m.db.select().from(m.schema.journalEntries);
    expect(rows.map((row) => row.userId)).toEqual(["bruno"]);
    expect(await m.journal.getJournalEntry(ana, ana.todayIso)).toBeNull();
    const asBruno = await m.actions.searchJournalAction({ q: "bruno" });
    expect(asBruno?.data?.hits).toHaveLength(1);
    signedIn.id = "ana";
    const asAna = await m.actions.searchJournalAction({ q: "bruno" });
    expect(asAna?.data?.hits).toEqual([]);
  });

  it("validate the input with the messages in pt-BR", async () => {
    const ctx = await m.context.getUserContext("ana");
    const base = {
      day: ctx.todayIso,
      revision: 0,
      body: null,
      wentWell: null,
      worried: null,
      grateful: null,
    };
    const save = async (input: Record<string, unknown>) =>
      (
        await m.actions.saveJournalEntryAction({
          ...base,
          ...input,
        } as Parameters<typeof m.actions.saveJournalEntryAction>[0])
      )?.validationErrors;
    expect((await save({ day: "2026-13-01" }))?.fieldErrors?.day?.[0]).toBe(
      "Data inválida.",
    );
    expect((await save({ revision: -1 }))?.fieldErrors?.revision).toBeDefined();
    expect(
      (await save({ revision: 1.5 }))?.fieldErrors?.revision,
    ).toBeDefined();
    expect(
      (await save({ body: "x".repeat(5_001) }))?.fieldErrors?.body?.[0],
    ).toBe(m.messages.JOURNAL_BODY_LONG);
    expect(
      (await save({ grateful: "x".repeat(1_001) }))?.fieldErrors?.grateful?.[0],
    ).toBe(m.messages.JOURNAL_ANSWER_LONG);
    expect(
      (await m.actions.searchJournalAction({ q: "x".repeat(81) }))
        ?.validationErrors?.fieldErrors?.q?.[0],
    ).toBe(m.messages.JOURNAL_SEARCH_LONG);
    expect(
      (await m.actions.deleteJournalEntryAction({ day: "ontem" }))
        ?.validationErrors,
    ).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("answer a stale revision with the conflict message and change nothing", async () => {
    const ctx = await m.context.getUserContext("ana");
    const input = {
      day: ctx.todayIso,
      body: "Primeira",
      wentWell: null,
      worried: null,
      grateful: null,
    };
    await m.actions.saveJournalEntryAction({ ...input, revision: 0 });
    const stale = await m.actions.saveJournalEntryAction({
      ...input,
      body: "Outra",
      revision: 0,
    });
    expect(stale?.serverError).toBe(m.messages.JOURNAL_CONFLICT);
    expect((await m.journal.getJournalEntry(ctx, ctx.todayIso))?.body).toBe(
      "Primeira",
    );
  });
});

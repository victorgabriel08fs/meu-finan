// Diário of the Assistente against a real (in-memory) Postgres: the optimistic
// revision, the day limits, the list, the search and isolation between
// accounts.
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

let journal: typeof import("./journal");
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");

// 14/out/2026, 12:00 in São Paulo.
const NOW = Date.UTC(2026, 9, 14, 15, 0, 0);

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
  const context = await import("./context");
  journal = await import("./journal");
  ana = await context.getUserContext("ana", { now: NOW });
  bruno = await context.getUserContext("bruno", { now: NOW });
}, 120_000);

const empty = { body: null, wentWell: null, worried: null, grateful: null };

describe("saveJournalEntry", () => {
  it("creates at revision 1 and bumps it on each save", async () => {
    const first = await journal.saveJournalEntry(ana, {
      day: "2026-10-01",
      revision: 0,
      ...empty,
      body: "  Primeiro dia  \r\n\r\n\r\nfim ",
    });
    expect(first).toMatchObject({ revision: 1, deleted: false });
    const second = await journal.saveJournalEntry(ana, {
      day: "2026-10-01",
      revision: 1,
      ...empty,
      body: "Primeiro dia",
      grateful: "Café",
    });
    expect(second.revision).toBe(2);
    const entry = await journal.getJournalEntry(ana, "2026-10-01");
    expect(entry).toMatchObject({ body: "Primeiro dia", grateful: "Café" });
  });

  it("refuses a stale revision and a new page over an existing one", async () => {
    await expect(
      journal.saveJournalEntry(ana, {
        day: "2026-10-01",
        revision: 1,
        ...empty,
        body: "outra aba",
      }),
    ).rejects.toThrow(journal.JOURNAL_CONFLICT);
    await expect(
      journal.saveJournalEntry(ana, {
        day: "2026-10-01",
        revision: 0,
        ...empty,
        body: "outra aba",
      }),
    ).rejects.toThrow(journal.JOURNAL_CONFLICT);
    const entry = await journal.getJournalEntry(ana, "2026-10-01");
    expect(entry?.body).toBe("Primeiro dia");
  });

  it("deletes when everything is empty, and refuses a stale delete", async () => {
    await journal.saveJournalEntry(ana, {
      day: "2026-10-02",
      revision: 0,
      ...empty,
      worried: "x",
    });
    await expect(
      journal.saveJournalEntry(ana, {
        day: "2026-10-02",
        revision: 5,
        ...empty,
      }),
    ).rejects.toThrow(journal.JOURNAL_CONFLICT);
    const done = await journal.saveJournalEntry(ana, {
      day: "2026-10-02",
      revision: 1,
      ...empty,
      worried: "   ",
    });
    expect(done).toEqual({ revision: 0, deleted: true, updatedAt: null });
    expect(await journal.getJournalEntry(ana, "2026-10-02")).toBeNull();
  });

  it("limits the day: not in the future, a new page up to a year back", async () => {
    await expect(
      journal.saveJournalEntry(ana, {
        day: "2026-10-15",
        revision: 0,
        ...empty,
        body: "x",
      }),
    ).rejects.toThrow(journal.JOURNAL_DAY_FUTURE);
    await expect(
      journal.saveJournalEntry(ana, {
        day: "2025-10-13",
        revision: 0,
        ...empty,
        body: "x",
      }),
    ).rejects.toThrow(journal.JOURNAL_DAY_TOO_OLD);
    await db
      .insert(schema.journalEntries)
      .values({ userId: "ana", day: "2025-09-01", body: "antiga" });
    const edited = await journal.saveJournalEntry(ana, {
      day: "2025-09-01",
      revision: 1,
      ...empty,
      body: "antiga, editada",
    });
    expect(edited.revision).toBe(2);
  });
});

describe("list and search", () => {
  beforeAll(async () => {
    await journal.saveJournalEntry(ana, {
      day: "2026-10-05",
      revision: 0,
      ...empty,
      body: "A Reunião de planejamento foi difícil. 100% cansada_hoje.",
    });
    await journal.saveJournalEntry(ana, {
      day: "2026-10-06",
      revision: 0,
      ...empty,
      worried: "Se a proposta da reunião vai ser aprovada.",
    });
  });

  it("lists newest first, with the answered prompts", async () => {
    const { items, hasMore } = await journal.listJournalEntries(ana, {
      before: "2026-10-07",
      limit: 2,
    });
    expect(items.map((item) => item.day)).toEqual(["2026-10-06", "2026-10-05"]);
    expect(items[0].answered).toEqual(["worried"]);
    expect(hasMore).toBe(true);
  });

  it("finds without accents or case, every term, only the person's", async () => {
    const found = await journal.searchJournal(ana, "REUNIAO");
    expect(found.hits.map((hit) => hit.day)).toEqual([
      "2026-10-06",
      "2026-10-05",
    ]);
    expect(found.hits[0].field).toBe("worried");
    const [hit] = found.hits.slice(1);
    const [start, end] = hit.ranges[0];
    expect(hit.text.slice(start, end)).toBe("Reunião");
    expect(
      (await journal.searchJournal(ana, "reuniao proposta")).hits,
    ).toHaveLength(1);
    expect((await journal.searchJournal(ana, "0%")).hits).toHaveLength(1);
    expect((await journal.searchJournal(ana, "o_d")).hits).toHaveLength(0);
    expect((await journal.searchJournal(bruno, "reuniao")).hits).toHaveLength(
      0,
    );
  });

  it("the hub carries no text", async () => {
    const hub = await journal.journalHub(ana);
    expect(hub.today).toBeNull();
    expect(hub.total).toBeGreaterThan(0);
  });
});

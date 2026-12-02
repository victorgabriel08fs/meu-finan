// Mood of the Assistente (doc 02 §6.21) against a real (in-memory) Postgres:
// one entry per person and day, the day limits, isolation between accounts,
// the 30-day history and spending per mood (paid expenses only).
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Domain = {
  accounts: typeof import("./accounts");
  context: typeof import("./context");
  mood: typeof import("./mood");
  transactions: typeof import("./transactions");
};

let d: Domain;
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
  d = {
    accounts: await import("./accounts"),
    context: await import("./context"),
    mood: await import("./mood"),
    transactions: await import("./transactions"),
  };
  ana = await d.context.getUserContext("ana", { now: NOW });
  bruno = await d.context.getUserContext("bruno", { now: NOW });
}, 120_000);

describe("saveMoodEntry", () => {
  it("keeps one entry per day: a second save replaces it", async () => {
    await d.mood.saveMoodEntry(ana, { day: "2026-10-10", level: 2 });
    const saved = await d.mood.saveMoodEntry(ana, {
      day: "2026-10-10",
      level: 4,
      note: "  dia   bom  ",
    });
    expect(saved).toEqual({ day: "2026-10-10", level: 4, note: "dia bom" });
    const rows = await d.mood.listMoodEntries(ana, {
      from: "2026-10-10",
      to: "2026-10-10",
    });
    expect(rows).toHaveLength(1);
  });

  it("stores an empty note as none", async () => {
    const saved = await d.mood.saveMoodEntry(ana, {
      day: "2026-10-11",
      level: 3,
      note: "   ",
    });
    expect(saved.note).toBeNull();
  });

  it("refuses a future day, a day older than a year and a bad level", async () => {
    await expect(
      d.mood.saveMoodEntry(ana, { day: "2026-10-15", level: 3 }),
    ).rejects.toThrow(d.mood.MOOD_DAY_FUTURE);
    await expect(
      d.mood.saveMoodEntry(ana, { day: "2025-10-13", level: 3 }),
    ).rejects.toThrow(d.mood.MOOD_DAY_TOO_OLD);
    await expect(
      d.mood.saveMoodEntry(ana, { day: "2025-10-14", level: 3 }),
    ).resolves.toMatchObject({ level: 3 });
    await expect(
      d.mood.saveMoodEntry(ana, { day: "2026-10-01", level: 6 }),
    ).rejects.toThrow(d.mood.MOOD_LEVEL_INVALID);
  });
});

describe("isolation and delete", () => {
  it("never reads or deletes another person's entry of the same day", async () => {
    await d.mood.saveMoodEntry(ana, { day: "2026-10-12", level: 1 });
    expect(await d.mood.getMoodEntry(bruno, "2026-10-12")).toBeNull();
    expect(await d.mood.deleteMoodEntry(bruno, "2026-10-12")).toBeNull();
    expect(await d.mood.getMoodEntry(ana, "2026-10-12")).toMatchObject({
      level: 1,
    });
  });

  it("returns the deleted entry, so it can be restored", async () => {
    await d.mood.saveMoodEntry(ana, {
      day: "2026-10-13",
      level: 5,
      note: "praia",
    });
    const deleted = await d.mood.deleteMoodEntry(ana, "2026-10-13");
    expect(deleted).toEqual({ day: "2026-10-13", level: 5, note: "praia" });
    expect(await d.mood.getMoodEntry(ana, "2026-10-13")).toBeNull();
    expect(await d.mood.deleteMoodEntry(ana, "2026-10-13")).toBeNull();
  });
});

describe("moodHistory", () => {
  it("lists 30 days, today first, with or without an entry", async () => {
    const days = await d.mood.moodHistory(ana);
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ day: "2026-10-14", entry: null });
    expect(days[29]?.day).toBe("2026-09-15");
    expect(days.find((day) => day.day === "2026-10-10")?.entry).toMatchObject({
      level: 4,
    });
  });
});

describe("moodSpendingInsight", () => {
  it("counts only the person's paid expenses of each recorded day", async () => {
    // A fresh person, so the entries above do not count.
    await db
      .insert(schema.user)
      .values({ id: "carla", name: "Carla", email: "carla@exemplo.com" });
    const { ensureOwnerDefaults } = await import("../db/seed-defaults");
    await ensureOwnerDefaults("carla");
    const carla = await d.context.getUserContext("carla", { now: NOW });
    const checking = await d.accounts.createAccount("carla", {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
    const savings = await d.accounts.createAccount("carla", {
      name: "Poupança",
      type: "savings",
      initialBalanceCents: 0,
    });
    const card = await d.accounts.createAccount("carla", {
      name: "Cartão",
      type: "credit_card",
      initialBalanceCents: 0,
      card: { limitCents: 500_000, closingDay: 5, dueDay: 12 },
    });
    const expense = (
      accountId: string,
      amountCents: number,
      occurredOn: string,
      paid?: boolean,
    ) =>
      d.transactions.createTransaction(carla, {
        kind: "expense",
        amountCents,
        accountId,
        categoryId: null,
        description: "Gasto",
        occurredOn,
        paid,
      });
    const bad = ["2026-10-01", "2026-10-02", "2026-10-03"];
    const good = ["2026-10-06", "2026-10-07", "2026-10-08"];
    for (const day of bad) {
      await d.mood.saveMoodEntry(carla, { day, level: 1 });
    }
    for (const day of good) {
      await d.mood.saveMoodEntry(carla, { day, level: 5 });
    }
    await expense(checking, 9_000, "2026-10-01");
    await expense(card, 3_000, "2026-10-02"); // card purchase: counts
    await expense(checking, 50_000, "2026-10-03", false); // pending: no
    const removed = await expense(checking, 70_000, "2026-10-03");
    await d.transactions.deleteTransaction(carla, removed.ids[0] ?? "");
    await d.transactions.createTransfer(carla, {
      fromAccountId: checking,
      toAccountId: savings,
      amountCents: 80_000,
      occurredOn: "2026-10-06",
    });
    await expense(checking, 1_500, "2026-10-07");
    // Someone else's expense on a recorded day.
    const brunoAccount = await d.accounts.createAccount("bruno", {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
    await d.transactions.createTransaction(bruno, {
      kind: "expense",
      amountCents: 99_900,
      accountId: brunoAccount,
      categoryId: null,
      description: "Gasto",
      occurredOn: "2026-10-08",
    });

    const insight = await d.mood.moodSpendingInsight(carla);
    expect(insight.from).toBe("2026-07-17");
    expect(insight.to).toBe("2026-10-14");
    expect(insight.levels[0]).toMatchObject({ days: 3, totalCents: 12_000 });
    expect(insight.levels[4]).toMatchObject({ days: 3, totalCents: 1_500 });
    expect(insight.low.averageCents).toBe(4_000);
    expect(insight.high.averageCents).toBe(500);
    expect(insight.verdict).toBe("more_on_low");
    expect(insight.differenceCents).toBe(3_500);
  });
});

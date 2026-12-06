// Quando você gasta against a real (in-memory) Postgres: which expenses carry
// a time (the person's time zone, entered on the same day), the marks (only
// on the person's own expenses, cleared, gone with the transaction), the
// patterns and the nights of the weekly review.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Domain = {
  accounts: typeof import("./accounts");
  context: typeof import("./context");
  impulse: typeof import("./impulse");
};

let d: Domain;
let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
const accounts: Record<string, string> = {};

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
    impulse: await import("./impulse"),
  };
  for (const id of ["ana", "bruno"]) {
    accounts[id] = await d.accounts.createAccount(id, {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
  }
  ana = await d.context.getUserContext("ana", { now: NOW });
  bruno = await d.context.getUserContext("bruno", { now: NOW });
}, 120_000);

beforeEach(async () => {
  await db.delete(schema.impulseMarks);
  await db.delete(schema.transactions);
});

/** An expense of `on`, entered at the instant `at` (ISO, with offset). */
async function expense(
  userId: string,
  on: string,
  at: string,
  extra: Partial<typeof schema.transactions.$inferInsert> = {},
) {
  const [row] = await db
    .insert(schema.transactions)
    .values({
      userId,
      accountId: accounts[userId] as string,
      kind: "expense",
      amountCents: -3_000,
      description: "Lanche",
      occurredOn: on,
      createdAt: new Date(at),
      ...extra,
    })
    .returning({ id: schema.transactions.id });
  return row?.id as string;
}

describe("impulseExpenses", () => {
  it("keeps paid expenses one by one, with a time only on the same local day", async () => {
    const late = await expense("ana", "2026-10-10", "2026-10-10T23:20-03:00");
    const otherDay = await expense(
      "ana",
      "2026-10-09",
      "2026-10-10T09:00-03:00",
    );
    await expense("ana", "2026-10-10", "2026-10-10T12:00-03:00", {
      status: "pending",
    });
    await expense("ana", "2026-10-10", "2026-10-10T12:00-03:00", {
      deletedAt: new Date(),
    });
    await expense("ana", "2026-10-10", "2026-10-10T12:00-03:00", {
      kind: "income",
      amountCents: 5_000,
    });
    await expense("ana", "2026-10-10", "2026-10-10T12:00-03:00", {
      transferId: "0b3f6c1e-8d2a-4c57-9a41-5e7d2f9b1c33",
    });
    await expense("bruno", "2026-10-10", "2026-10-10T23:00-03:00");
    const rows = await d.impulse.impulseExpenses(ana, {
      from: "2026-10-01",
      to: "2026-10-14",
    });
    expect(rows.map((row) => row.id).sort()).toEqual([late, otherDay].sort());
    expect(rows.find((row) => row.id === late)).toMatchObject({
      cents: 3_000,
      localHour: 23,
    });
    expect(rows.find((row) => row.id === otherDay)).toMatchObject({
      createdAtMs: null,
      localHour: null,
    });
  });

  it("reads the hour in the person's time zone", async () => {
    // 23:30 in São Paulo is 22:30 in Manaus.
    const id = await expense("ana", "2026-10-10", "2026-10-10T23:30-03:00");
    const manaus = { ...ana, timeZone: "America/Manaus" };
    const [row] = await d.impulse.impulseExpenses(manaus, {
      from: "2026-10-10",
      to: "2026-10-10",
    });
    expect(row).toMatchObject({ id, localHour: 22 });
  });
});

describe("setImpulseMark", () => {
  it("marks, changes and clears a mark of the person's own expense", async () => {
    const id = await expense("ana", "2026-10-10", "2026-10-10T23:20-03:00");
    await d.impulse.setImpulseMark(ana, { transactionId: id, impulse: true });
    expect(await d.impulse.impulseMarksOf(ana)).toEqual(new Map([[id, true]]));
    await d.impulse.setImpulseMark(ana, { transactionId: id, impulse: false });
    expect(await d.impulse.impulseMarksOf(ana, [id])).toEqual(
      new Map([[id, false]]),
    );
    await d.impulse.setImpulseMark(ana, { transactionId: id, impulse: null });
    expect(await d.impulse.impulseMarksOf(ana)).toEqual(new Map());
  });

  it("refuses someone else's expense, a deleted one and an income", async () => {
    const anas = await expense("ana", "2026-10-10", "2026-10-10T23:20-03:00");
    const deleted = await expense(
      "ana",
      "2026-10-10",
      "2026-10-10T12:00-03:00",
      { deletedAt: new Date() },
    );
    const income = await expense(
      "ana",
      "2026-10-10",
      "2026-10-10T12:00-03:00",
      { kind: "income", amountCents: 1_000 },
    );
    await expect(
      d.impulse.setImpulseMark(bruno, { transactionId: anas, impulse: true }),
    ).rejects.toThrow(d.impulse.IMPULSE_NOT_FOUND);
    for (const id of [deleted, income]) {
      await expect(
        d.impulse.setImpulseMark(ana, { transactionId: id, impulse: true }),
      ).rejects.toThrow(d.impulse.IMPULSE_NOT_FOUND);
    }
    await d.impulse.setImpulseMark(ana, { transactionId: anas, impulse: true });
    expect(await d.impulse.impulseMarksOf(bruno)).toEqual(new Map());
  });

  it("goes with the transaction", async () => {
    const id = await expense("ana", "2026-10-10", "2026-10-10T23:20-03:00");
    await d.impulse.setImpulseMark(ana, { transactionId: id, impulse: true });
    await db.delete(schema.transactions).where(eq(schema.transactions.id, id));
    expect(await d.impulse.impulseMarksOf(ana)).toEqual(new Map());
  });
});

/** 30 small expenses at noon and small ones late on 8 nights spread out. */
async function seedLateNights(userId: string) {
  for (let i = 0; i < 30; i += 1) {
    const on = new Date(Date.UTC(2026, 6, 20 + i * 2))
      .toISOString()
      .slice(0, 10);
    await expense(userId, on, `${on}T12:00-03:00`);
  }
  const nights: string[] = [];
  for (const on of [
    "2026-07-20",
    "2026-08-01",
    "2026-08-12",
    "2026-08-25",
    "2026-09-05",
    "2026-09-20",
    "2026-10-06",
    "2026-10-12",
    "2026-10-13",
  ]) {
    nights.push(await expense(userId, on, `${on}T23:10-03:00`));
  }
  return nights;
}

describe("impulseOverview", () => {
  it("shows the late nights, lists the recent ones and leaves out “Não foi”", async () => {
    const nights = await seedLateNights("ana");
    const overview = await d.impulse.impulseOverview(ana);
    expect(overview.enough).toBe(true);
    expect(overview.patterns.map((p) => p.kind)).toContain("late_night");
    expect(overview.recent.map((item) => item.id)).toEqual([
      nights[8],
      nights[7],
      nights[6],
      nights[5],
    ]);
    expect(overview.recent[0]).toMatchObject({
      time: "23h10",
      reasons: ["late"],
      mark: null,
    });

    for (const id of nights.slice(0, 5)) {
      await d.impulse.setImpulseMark(ana, {
        transactionId: id,
        impulse: false,
      });
    }
    await d.impulse.setImpulseMark(ana, {
      transactionId: nights[8] as string,
      impulse: true,
    });
    const after = await d.impulse.impulseOverview(ana);
    expect(after.patterns.map((p) => p.kind)).not.toContain("late_night");
    expect(after.markedImpulse).toBe(1);
    expect(after.recent[0]?.mark).toBe(true);
    // Bruno sees nothing of Ana's.
    expect((await d.impulse.impulseOverview(bruno)).recent).toEqual([]);
  });
});

describe("impulseWeekNights", () => {
  it("counts the nights of the week and the one before, null without enough", async () => {
    const week = {
      start: "2026-10-12",
      end: "2026-10-18",
      days: [],
    };
    const previous = { start: "2026-10-05", end: "2026-10-11", days: [] };
    expect(await d.impulse.impulseWeekNights(ana, week, previous)).toEqual({
      week: null,
      previous: null,
    });
    await seedLateNights("ana");
    expect(await d.impulse.impulseWeekNights(ana, week, previous)).toEqual({
      week: 2,
      previous: 1,
    });
  });
});

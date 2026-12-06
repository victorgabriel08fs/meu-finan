// The Assistente's parts of the monthly recap against a real (in-memory)
// Postgres: the closed month's mood, sleep, small expenses, habits and goals
// with the month before, the edges of the period (local midnights, a month
// that starts on the 5th), and that nothing of another person gets in.
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");
let recapOf: typeof import("./month-recap-assistant");
let closing: typeof import("./month-closing");
let moodPatterns: typeof import("./mood-patterns");
let sleepPatterns: typeof import("./sleep-patterns");
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
let cris: import("./context").UserContext;

// 14/nov/2026, 12:00 in São Paulo: October is the last closed month.
const NOW = Date.UTC(2026, 10, 14, 15, 0, 0);

const rangeOf = (ctx: import("./context").UserContext) =>
  closing.closingRange(ctx, null).range;

async function account(userId: string): Promise<string> {
  const { createAccount } = await import("./accounts");
  return createAccount(userId, {
    name: "Conta",
    type: "checking",
    initialBalanceCents: 0,
  });
}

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
    { id: "cris", name: "Cris", email: "cris@exemplo.com" },
  ]);
  for (const id of ["ana", "bruno", "cris"]) await ensureOwnerDefaults(id);
  const context = await import("./context");
  recapOf = await import("./month-recap-assistant");
  closing = await import("./month-closing");
  moodPatterns = await import("./mood-patterns");
  sleepPatterns = await import("./sleep-patterns");
  ana = await context.getUserContext("ana", { now: NOW });
  bruno = await context.getUserContext("bruno", { now: NOW });
  cris = await context.getUserContext("cris", { now: NOW });
  const accounts = { ana: await account("ana"), bruno: await account("bruno") };

  // Moods ------------------------------------------------------------------
  const moodDays = (user: string, days: string[], level: number) =>
    days.map((day) => ({ userId: user, day, level }));
  await db.insert(schema.moodEntries).values([
    ...moodDays("ana", ["2026-10-02", "2026-10-03", "2026-10-04"], 2),
    ...moodDays(
      "ana",
      [
        "2026-10-05",
        "2026-10-06",
        "2026-10-07",
        "2026-10-08",
        "2026-10-09",
        "2026-10-10",
      ],
      4,
    ),
    // Outside the calendar October: November.
    ...moodDays("ana", ["2026-11-01", "2026-11-04", "2026-11-05"], 5),
    // The month before.
    ...moodDays("ana", ["2026-09-10", "2026-09-11"], 3),
    ...moodDays("bruno", ["2026-10-02", "2026-10-03"], 1),
  ]);

  // Sleep ------------------------------------------------------------------
  const night = (user: string, day: string, minutes: number) => ({
    userId: user,
    day,
    sleepMinutes: minutes,
    sleepQuality: 4,
    energy: 3,
  });
  await db
    .insert(schema.sleepEntries)
    .values([
      ...["01", "02", "03", "04", "05", "06"].map((d) =>
        night("ana", `2026-10-${d}`, 420),
      ),
      night("ana", "2026-11-01", 600),
      night("ana", "2026-09-20", 360),
      night("bruno", "2026-10-02", 200),
    ]);

  // Small expenses ---------------------------------------------------------
  const expense = async (
    user: "ana" | "bruno",
    on: string,
    time: string,
    cents = 3_000,
  ) => {
    const [row] = await db
      .insert(schema.transactions)
      .values({
        userId: user,
        accountId: accounts[user],
        kind: "expense",
        amountCents: -cents,
        description: "Lanche",
        occurredOn: on,
        createdAt: new Date(`${on}T${time}-03:00`),
      })
      .returning({ id: schema.transactions.id });
    return row?.id as string;
  };
  for (let day = 1; day <= 20; day += 1) {
    await expense("ana", `2026-10-${String(day).padStart(2, "0")}`, "12:00");
  }
  await expense("ana", "2026-10-21", "23:30");
  await expense("ana", "2026-10-22", "23:30");
  await expense("ana", "2026-10-23", "12:00", 20_000);
  const notIt = await expense("ana", "2026-10-24", "23:40");
  const impulse = await expense("ana", "2026-10-25", "12:00");
  await expense("ana", "2026-11-01", "12:00");
  await expense("ana", "2026-09-10", "12:00");
  await expense("ana", "2026-09-11", "23:30");
  const impulseBefore = await expense("ana", "2026-09-12", "12:00");
  for (let day = 1; day <= 25; day += 1) {
    await expense("bruno", `2026-10-${String(day).padStart(2, "0")}`, "23:30");
  }
  await db.insert(schema.impulseMarks).values([
    { userId: "ana", transactionId: notIt, impulse: false },
    { userId: "ana", transactionId: impulse, impulse: true },
    { userId: "ana", transactionId: impulseBefore, impulse: true },
  ]);

  // Habits -----------------------------------------------------------------
  const habit = async (
    user: string,
    name: string,
    values: Partial<typeof schema.habits.$inferInsert>,
    marks: string[],
  ) => {
    const [row] = await db
      .insert(schema.habits)
      .values({
        userId: user,
        name,
        icon: "droplet",
        color: "cat-1",
        frequency: "daily",
        startsOn: "2026-09-01",
        ...values,
      })
      .returning({ id: schema.habits.id });
    if (marks.length === 0) return;
    await db.insert(schema.habitChecks).values(
      marks.map((day) => ({
        userId: user,
        habitId: row?.id as string,
        day,
      })),
    );
  };
  await habit("ana", "Diário", { sortOrder: 1 }, [
    "2026-09-30",
    "2026-10-01",
    "2026-10-31",
    "2026-11-01",
  ]);
  await habit(
    "ana",
    "Três vezes",
    { frequency: "weekly", timesPerWeek: 3, sortOrder: 2 },
    [
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
      "2026-10-04",
      "2026-10-05",
      "2026-10-06",
    ],
  );
  await habit(
    "ana",
    "Dias úteis",
    { frequency: "weekdays", weekdays: 62, sortOrder: 3 },
    ["2026-10-02", "2026-10-03"],
  );
  await habit("ana", "Começa depois", { startsOn: "2026-11-02" }, []);
  await habit(
    "ana",
    "Arquivado",
    { archivedAt: new Date("2026-10-20T12:00:00Z") },
    ["2026-10-02"],
  );
  await habit("bruno", "Do Bruno", {}, ["2026-10-02", "2026-10-03"]);

  // Goals ------------------------------------------------------------------
  const [goal] = await db
    .insert(schema.personalGoals)
    .values([
      {
        userId: "ana",
        name: "Inglês",
        area: "studies",
        startedOn: "2026-09-01",
      },
      {
        userId: "ana",
        name: "Correr",
        area: "health",
        startedOn: "2026-09-01",
        completedOn: "2026-10-01",
      },
      {
        userId: "ana",
        name: "Mudança",
        area: "personal",
        startedOn: "2026-09-01",
        completedOn: "2026-10-31",
      },
      {
        userId: "ana",
        name: "Antes",
        area: "other",
        startedOn: "2026-08-01",
        completedOn: "2026-09-30",
      },
      {
        userId: "ana",
        name: "Depois",
        area: "other",
        startedOn: "2026-08-01",
        completedOn: "2026-11-01",
      },
    ])
    .returning({ id: schema.personalGoals.id });
  const goalId = goal?.id as string;
  await db.insert(schema.personalGoalSteps).values([
    // 30/set 23:50 local: the month before.
    {
      userId: "ana",
      goalId,
      title: "a",
      doneAt: new Date("2026-10-01T02:50:00Z"),
    },
    // 1/out 00:10 local: in.
    {
      userId: "ana",
      goalId,
      title: "b",
      doneAt: new Date("2026-10-01T03:10:00Z"),
    },
    // 31/out 23:30 local: in.
    {
      userId: "ana",
      goalId,
      title: "c",
      doneAt: new Date("2026-11-01T02:30:00Z"),
    },
    // 1/nov 00:10 local: out.
    {
      userId: "ana",
      goalId,
      title: "d",
      doneAt: new Date("2026-11-01T03:10:00Z"),
    },
  ]);
  const [other] = await db
    .insert(schema.personalGoals)
    .values({
      userId: "bruno",
      name: "Do Bruno",
      area: "other",
      startedOn: "2026-09-01",
      completedOn: "2026-10-10",
    })
    .returning({ id: schema.personalGoals.id });
  await db.insert(schema.personalGoalSteps).values({
    userId: "bruno",
    goalId: other?.id as string,
    title: "x",
    doneAt: new Date("2026-10-10T15:00:00Z"),
  });
}, 120_000);

describe("monthAssistantRecap: the month and the one before", () => {
  it("reads the closed month's mood and sleep, with the month before", async () => {
    const recap = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(recap).toMatchObject({
      start: "2026-10-01",
      end: "2026-10-31",
      month: "2026-10",
      previousMonth: "2026-09",
    });
    expect(recap.mood.month.recorded).toBe(9);
    expect(recap.mood.month.elapsed).toBe(31);
    expect(recap.mood.month.distribution).toMatchObject({ 2: 3, 4: 6 });
    expect(recap.mood.previous.recorded).toBe(2);
    expect(recap.sleep.month.recorded).toBe(6);
    expect(recap.sleep.month.averageMinutes).toBe(420);
    expect(recap.sleep.previous.recorded).toBe(1);
    expect(recap.sleep.previous.averageMinutes).toBe(360);
  });

  it("counts the small expenses of the month with the window's limit", async () => {
    const { small } = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(small.enough).toBe(true);
    expect(small.limitCents).toBe(3_000);
    // 20 by day + 2 late + 1 marked impulse; the R$ 200 is not small and the
    // "Não foi" is out of everything.
    expect(small.month).toEqual({
      count: 23,
      totalCents: 69_000,
      lateNights: 2,
      streakDays: 0,
    });
    // Two in September (one late) and the one marked impulse, with the same limit.
    expect(small.previous).toMatchObject({ count: 3, lateNights: 1 });
    // Only the marks of the month: the September one stays out.
    expect(small.markedImpulse).toBe(1);
  });

  it("sums the habits by the rules of the period", async () => {
    const { habits } = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(
      habits.items.map((item) => [item.name, item.done, item.target]),
    ).toEqual([
      // Marks of 30/set and 1/nov do not count.
      ["Diário", 2, 31],
      // First week cut by the month (2 of 3), second 2 of 3.
      ["Três vezes", 4, 14],
      // 22 weekdays; Saturday's mark is not planned.
      ["Dias úteis", 1, 22],
    ]);
    expect(habits.done).toBe(7);
    expect(habits.target).toBe(67);
  });

  it("takes the steps and goals between the local midnights of the month", async () => {
    const { goals } = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(goals.stepsDone).toBe(2);
    expect(goals.completed.map((goal) => goal.name)).toEqual([
      "Correr",
      "Mudança",
    ]);
  });

  it("follows a month that starts on the 5th", async () => {
    const fifth = { ...ana, monthStartDay: 5 };
    const recap = await recapOf.monthAssistantRecap(fifth, rangeOf(fifth));
    expect(recap.start).toBe("2026-10-05");
    expect(recap.end).toBe("2026-11-04");
    // 5 to 10/out, 1/nov and 4/nov.
    expect(recap.mood.month.recorded).toBe(8);
    expect(recap.mood.month.elapsed).toBe(31);
    // The month before: 10 and 11/set, and 2 to 4/out.
    expect(recap.mood.previous.recorded).toBe(5);
  });
});

describe("monthAssistantRecap: patterns window", () => {
  it("ends the patterns' window on the month's last day", async () => {
    const mood = await moodPatterns.moodPatternsBetween(
      ana,
      "2026-08-03",
      "2026-10-31",
    );
    expect(mood).toMatchObject({ from: "2026-08-03", to: "2026-10-31" });
    const sleep = await sleepPatterns.sleepPatternsBetween(
      ana,
      "2026-08-03",
      "2026-10-31",
    );
    // The night of 1/nov is out of the window.
    expect(sleep.nights).toBe(7);
    const today = await sleepPatterns.sleepPatternsOf(ana);
    expect(today.to).toBe("2026-11-14");
    expect(today.nights).toBe(8);
  });

  it("has no pattern without enough days", async () => {
    const recap = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(recap.mood.pattern).toBeNull();
    expect(recap.sleep.pattern).toBeNull();
    expect(recap.small.pattern).toBeNull();
  });
});

describe("monthAssistantRecap: isolation and emptiness", () => {
  it("never reads another person's data", async () => {
    const recap = await recapOf.monthAssistantRecap(bruno, rangeOf(bruno));
    expect(recap.mood.month.recorded).toBe(2);
    expect(recap.mood.month.distribution[1]).toBe(2);
    expect(recap.sleep.month.recorded).toBe(1);
    expect(recap.small.month.count).toBe(25);
    expect(recap.habits.items.map((item) => item.name)).toEqual(["Do Bruno"]);
    expect(recap.goals.completed.map((goal) => goal.name)).toEqual([
      "Do Bruno",
    ]);
    expect(recap.goals.stepsDone).toBe(1);
    const anas = await recapOf.monthAssistantRecap(ana, rangeOf(ana));
    expect(JSON.stringify(anas)).not.toContain("Do Bruno");
  });

  it("is all empty for a person with nothing recorded", async () => {
    const recap = await recapOf.monthAssistantRecap(cris, rangeOf(cris));
    expect(recap.mood.month.recorded).toBe(0);
    expect(recap.mood.pattern).toBeNull();
    expect(recap.sleep.month.recorded).toBe(0);
    expect(recap.small.enough).toBe(false);
    expect(recap.small.month.count).toBe(0);
    expect(recap.small.markedImpulse).toBe(0);
    expect(recap.habits).toEqual({ done: 0, target: 0, items: [] });
    expect(recap.goals).toEqual({ stepsDone: 0, completed: [] });
  });
});

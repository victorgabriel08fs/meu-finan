// Weekly review of the Assistente against a real (in-memory) Postgres: the
// focus (save, last wins, remove with undo, the weeks it can change, the
// database checks), the review's numbers and isolation between accounts.
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

let review: typeof import("./weekly-review");
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
let empty: import("./context").UserContext;
let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");

// Saturday 5/dez/2026, 15:00 in São Paulo; the week runs from Monday 30/nov.
const NOW = Date.UTC(2026, 11, 5, 18, 0, 0);
const WEEK = "2026-11-30";
const LAST = "2026-11-23";
const NEXT = "2026-12-07";
const SECRET = "Texto secreto do diário da Ana";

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
  review = await import("./weekly-review");
  ana = await context.getUserContext("ana", { now: NOW });
  bruno = await context.getUserContext("bruno", { now: NOW });
  empty = await context.getUserContext("cris", { now: NOW });

  const { createAccount } = await import("./accounts");
  const { listCategories } = await import("./categories");
  const { createTransaction } = await import("./transactions");
  for (const person of [ana, bruno]) {
    const account = await createAccount(person.userId, {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
    const categories = await listCategories(person.userId);
    const market = categories.find((c) => c.name === "Mercado")?.id;
    if (!market) throw new Error("Mercado");
    const spend = (amountCents: number, occurredOn: string) =>
      createTransaction(person, {
        kind: "expense",
        amountCents,
        accountId: account,
        categoryId: market,
        description: "Compra",
        occurredOn,
      });
    if (person === ana) {
      await db.insert(schema.budgets).values([
        {
          userId: "ana",
          categoryId: market,
          month: "2026-11-01",
          amountCents: 300_000,
        },
        {
          userId: "ana",
          categoryId: market,
          month: "2026-12-01",
          amountCents: 310_000,
        },
      ]);
      await spend(5_000, "2026-11-30");
      await spend(3_000, "2026-12-02");
      await spend(20_000, "2026-11-25");
    } else {
      await spend(99_000, "2026-12-01");
    }
  }

  await db.insert(schema.moodEntries).values([
    { userId: "ana", day: "2026-11-30", level: 4 },
    { userId: "ana", day: "2026-12-01", level: 5 },
    { userId: "ana", day: "2026-12-02", level: 3 },
    { userId: "ana", day: "2026-11-23", level: 2 },
    { userId: "ana", day: "2026-11-24", level: 2 },
    { userId: "ana", day: "2026-11-25", level: 2 },
    { userId: "bruno", day: "2026-12-01", level: 1 },
  ]);

  const [water] = await db
    .insert(schema.habits)
    .values({
      userId: "ana",
      name: "Água",
      icon: "droplet",
      color: "cat-1",
      frequency: "daily",
      startsOn: "2026-12-02",
    })
    .returning({ id: schema.habits.id });
  const [bHabit] = await db
    .insert(schema.habits)
    .values({
      userId: "bruno",
      name: "Do Bruno",
      icon: "sun",
      color: "cat-2",
      frequency: "daily",
      startsOn: "2026-11-01",
    })
    .returning({ id: schema.habits.id });
  await db.insert(schema.habitChecks).values([
    { userId: "ana", habitId: water?.id as string, day: "2026-12-02" },
    { userId: "bruno", habitId: bHabit?.id as string, day: "2026-12-01" },
  ]);

  const [goal, done, due] = await db
    .insert(schema.personalGoals)
    .values([
      {
        userId: "ana",
        name: "Inglês",
        area: "studies",
        startedOn: "2026-10-01",
      },
      {
        userId: "ana",
        name: "Correr 5 km",
        area: "health",
        startedOn: "2026-10-01",
        completedOn: "2026-12-03",
      },
      {
        userId: "ana",
        name: "Mudança",
        area: "personal",
        startedOn: "2026-10-01",
        deadline: "2026-12-10",
      },
    ])
    .returning({ id: schema.personalGoals.id });
  void done;
  void due;
  const goalId = goal?.id as string;
  await db.insert(schema.personalGoalSteps).values([
    // Sunday 29/nov 23:50 local: the week before.
    {
      userId: "ana",
      goalId,
      title: "Antes",
      doneAt: new Date("2026-11-30T02:50:00Z"),
    },
    // Monday 30/nov 00:10 local: in.
    {
      userId: "ana",
      goalId,
      title: "Começo",
      doneAt: new Date("2026-11-30T03:10:00Z"),
    },
    // Sunday 6/dez 23:30 local (02:30Z on Monday): in.
    {
      userId: "ana",
      goalId,
      title: "Fim",
      doneAt: new Date("2026-12-07T02:30:00Z"),
    },
    // Monday 7/dez 00:10 local: the next week.
    {
      userId: "ana",
      goalId,
      title: "Depois",
      doneAt: new Date("2026-12-07T03:10:00Z"),
    },
  ]);
  const [bGoal] = await db
    .insert(schema.personalGoals)
    .values({
      userId: "bruno",
      name: "Do Bruno",
      area: "other",
      startedOn: "2026-10-01",
    })
    .returning({ id: schema.personalGoals.id });
  await db.insert(schema.personalGoalSteps).values({
    userId: "bruno",
    goalId: bGoal?.id as string,
    title: "Etapa do Bruno",
    doneAt: new Date("2026-12-01T15:00:00Z"),
  });

  await db.insert(schema.journalEntries).values([
    { userId: "ana", day: "2026-12-01", body: SECRET },
    { userId: "bruno", day: "2026-12-02", body: "Página do Bruno" },
  ]);
}, 120_000);

describe("saveWeeklyFocus", () => {
  it("creates, normalizes and lets the last save win", async () => {
    expect(
      await review.saveWeeklyFocus(ana, {
        weekStart: WEEK,
        focus: "  Cozinhar \n em casa ",
      }),
    ).toEqual({ focus: "Cozinhar em casa", previous: null });
    await review.saveWeeklyFocus(ana, {
      weekStart: WEEK,
      focus: "Cozinhar em casa 4 vezes",
    });
    expect(await review.weeklyFocusHub(ana)).toEqual({
      current: "Cozinhar em casa 4 vezes",
      next: null,
    });
  });

  it("removes an empty focus and returns it", async () => {
    await review.saveWeeklyFocus(ana, { weekStart: NEXT, focus: "Caminhar" });
    expect(
      await review.saveWeeklyFocus(ana, { weekStart: NEXT, focus: "  " }),
    ).toEqual({ focus: null, previous: "Caminhar" });
    expect((await review.weeklyFocusHub(ana)).next).toBeNull();
  });

  it("refuses other weeks and long text", async () => {
    await expect(
      review.saveWeeklyFocus(ana, { weekStart: "2026-12-01", focus: "x" }),
    ).rejects.toThrow(review.WEEKLY_FOCUS_WEEK_INVALID);
    await expect(
      review.saveWeeklyFocus(ana, { weekStart: LAST, focus: "x" }),
    ).rejects.toThrow(review.WEEKLY_FOCUS_CLOSED);
    await expect(
      review.saveWeeklyFocus(ana, { weekStart: "2026-12-14", focus: "x" }),
    ).rejects.toThrow(review.WEEKLY_FOCUS_CLOSED);
    await expect(
      review.saveWeeklyFocus(ana, { weekStart: WEEK, focus: "a".repeat(141) }),
    ).rejects.toThrow(review.WEEKLY_FOCUS_LONG);
  });

  it("is guarded by the database checks", async () => {
    await expect(
      db
        .insert(schema.weeklyFocus)
        .values({ userId: "ana", weekStart: "2026-12-01", focus: "x" }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(schema.weeklyFocus)
        .values({ userId: "ana", weekStart: LAST, focus: "a".repeat(141) }),
    ).rejects.toThrow();
  });

  it("keeps each person's focus apart", async () => {
    await review.saveWeeklyFocus(bruno, {
      weekStart: WEEK,
      focus: "Foco do Bruno",
    });
    expect((await review.weeklyFocusHub(ana)).current).toBe(
      "Cozinhar em casa 4 vezes",
    );
    expect((await review.weeklyFocusHub(bruno)).current).toBe("Foco do Bruno");
  });
});

describe("weeklyReview", () => {
  it("adds up the week", async () => {
    const result = await review.weeklyReview(ana, WEEK);
    expect(result.phase).toBe("current");
    expect(result.elapsed).toBe(6);
    expect(result.spending.spentCents).toBe(8_000);
    expect(result.spending.byDay.map((d) => d.cents)).toEqual([
      5_000, 0, 3_000, 0, 0, 0, 0,
    ]);
    expect(result.spending.previousSpentCents).toBe(20_000);
    // 1 day of November (30) and 6 of December (31).
    expect(result.spending.budget?.total.budgetCents).toBe(
      Math.round(300_000 / 30 + (310_000 * 6) / 31),
    );
    expect(result.spending.month).toBe("2026-11");
    expect(result.mood.week).toMatchObject({ average: 4, recorded: 3 });
    expect(result.mood.previous).toMatchObject({ average: 2, recorded: 3 });
    // Created on Wednesday: 5 days of target.
    expect(result.habits.habits).toHaveLength(1);
    expect(result.habits.target).toBe(5);
    expect(result.habits.done).toBe(1);
    expect(result.goals.steps.map((s) => s.title)).toEqual(["Começo", "Fim"]);
    expect(result.goals.completed.map((g) => g.name)).toEqual(["Correr 5 km"]);
    expect(result.goals.deadlines.map((g) => g.name)).toEqual(["Mudança"]);
    expect(result.journalDays).toEqual(["2026-12-01"]);
    expect(result.focus).toMatchObject({
      current: "Cozinhar em casa 4 vezes",
      currentEditable: true,
      nextEditable: true,
    });
    expect(result.highlights[0]?.id).toBe("goal_done");
    expect(result.isEmpty).toBe(false);
    expect(JSON.stringify(result)).not.toContain(SECRET);
    // Nothing of Bruno's.
    expect(JSON.stringify(result)).not.toContain("Bruno");
  });

  it("reviews a past week", async () => {
    const result = await review.weeklyReview(ana, LAST);
    expect(result.phase).toBe("past");
    expect(result.focus).toMatchObject({
      next: "Cozinhar em casa 4 vezes",
      currentEditable: false,
      nextEditable: true,
    });
    expect(result.goals.steps.map((s) => s.title)).toEqual(["Antes"]);
    expect(result.habits.habits).toEqual([]);
  });

  it("highlights the late-night small expenses against the week before", async () => {
    const { createAccount } = await import("./accounts");
    const { getUserContext } = await import("./context");
    await db
      .insert(schema.user)
      .values({ id: "dora", name: "Dora", email: "dora@exemplo.com" });
    const { ensureOwnerDefaults } = await import("../db/seed-defaults");
    await ensureOwnerDefaults("dora");
    const accountId = await createAccount("dora", {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0,
    });
    const at = (day: string, time: string) => new Date(`${day}T${time}-03:00`);
    const days = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) =>
        new Date(Date.UTC(2026, 9, from + i)).toISOString().slice(0, 10),
      );
    // 18 daytime expenses in October, then two late nights this week.
    const rows = [
      ...days(1, 18).map((day) => [day, "12:00"] as const),
      ["2026-11-30", "23:10"] as const,
      ["2026-12-01", "22:40"] as const,
    ];
    await db.insert(schema.transactions).values(
      rows.map(([day, time]) => ({
        userId: "dora",
        accountId,
        kind: "expense" as const,
        amountCents: -3_000,
        description: "Lanche",
        occurredOn: day,
        createdAt: at(day, time),
      })),
    );
    const dora = await getUserContext("dora", { now: NOW });
    const result = await review.weeklyReview(dora, WEEK);
    expect(result.highlights.map((h) => h.id)).toContain("late_nights_more");
    expect(
      result.highlights.find((h) => h.id === "late_nights_more")?.text,
    ).toBe(
      "Gastos pequenos tarde da noite em 2 noites, contra 0 na semana anterior.",
    );
    // Ana has no small expense at night: no such highlight.
    const anaReview = await review.weeklyReview(ana, WEEK);
    expect(anaReview.highlights.map((h) => h.id)).not.toContain(
      "late_nights_more",
    );
  });

  it("is empty for someone who recorded nothing", async () => {
    const result = await review.weeklyReview(empty, WEEK);
    expect(result.isEmpty).toBe(true);
    expect(result.highlights).toEqual([]);
    expect(result.suggestions).toEqual([]);
  });
});

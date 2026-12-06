// Habits of the Assistente against a real (in-memory) Postgres: create, edit,
// archive, delete (marks go too), the 12-active limit, names, order, the
// desired-state marks with their day rules, and isolation between accounts.
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Domain = {
  context: typeof import("./context");
  habits: typeof import("./habits");
};

let d: Domain;
let ana: import("./context").UserContext;
let bruno: import("./context").UserContext;
let db: typeof import("../db/client")["db"];
let schema: typeof import("../db/schema");

// Wednesday, 14/out/2026, 12:00 in São Paulo.
const NOW = Date.UTC(2026, 9, 14, 15, 0, 0);
const TODAY = "2026-10-14";

const daily = { kind: "daily" } as const;
const input = (
  name: string,
  frequency: import("@/lib/habits/rules").HabitFrequency = daily,
) => ({
  name,
  icon: "droplet" as const,
  color: "cat-1" as const,
  frequency,
});

async function names(ctx: import("./context").UserContext) {
  return (await d.habits.listHabits(ctx, { archived: false })).map(
    (h) => h.name,
  );
}

async function wipe(userId: string) {
  const { eq } = await import("drizzle-orm");
  await db.delete(schema.habits).where(eq(schema.habits.userId, userId));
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
  ]);
  await ensureOwnerDefaults("ana");
  await ensureOwnerDefaults("bruno");
  d = {
    context: await import("./context"),
    habits: await import("./habits"),
  };
  ana = await d.context.getUserContext("ana", { now: NOW });
  bruno = await d.context.getUserContext("bruno", { now: NOW });
}, 120_000);

describe("create, edit, archive, restore and delete", () => {
  it("creates starting today, in order, with a trimmed name", async () => {
    const a = await d.habits.createHabit(ana, input("  Beber   água "));
    await d.habits.createHabit(
      ana,
      input("Treinar", { kind: "weekly", times: 3 }),
    );
    expect(a.name).toBe("Beber água");
    expect(await names(ana)).toEqual(["Beber água", "Treinar"]);
    const habit = await d.habits.getHabit(ana, a.id);
    expect(habit).toMatchObject({
      startsOn: TODAY,
      archived: false,
      frequency: daily,
    });
  });

  it("refuses an empty or long name, no days and bad times", async () => {
    await expect(d.habits.createHabit(ana, input("   "))).rejects.toThrow(
      d.habits.HABIT_NAME_EMPTY,
    );
    await expect(
      d.habits.createHabit(ana, input("x".repeat(41))),
    ).rejects.toThrow(d.habits.HABIT_NAME_LONG);
    await expect(
      d.habits.createHabit(ana, input("Dias", { kind: "weekdays", days: [] })),
    ).rejects.toThrow(d.habits.HABIT_WEEKDAYS_EMPTY);
    await expect(
      d.habits.createHabit(ana, input("Vezes", { kind: "weekly", times: 7 })),
    ).rejects.toThrow(d.habits.HABIT_TIMES_INVALID);
  });

  it("refuses a repeated active name, ignoring case and accents", async () => {
    await expect(
      d.habits.createHabit(ana, input("BEBER AGUA")),
    ).rejects.toThrow(d.habits.HABIT_NAME_TAKEN);
  });

  it("edits, keeping the marks", async () => {
    const [water] = await d.habits.listHabits(ana, { archived: false });
    await d.habits.setHabitCheck(ana, {
      habitId: water.id,
      day: TODAY,
      done: true,
    });
    await d.habits.updateHabit(ana, water.id, {
      ...input("Água", { kind: "weekdays", days: [1, 3, 5] }),
      icon: "leaf",
      color: "cat-2",
    });
    const habit = await d.habits.getHabit(ana, water.id);
    expect(habit).toMatchObject({ name: "Água", icon: "leaf", color: "cat-2" });
    expect(habit?.frequency).toEqual({ kind: "weekdays", days: [1, 3, 5] });
    const checks = await d.habits.loadChecks(ana, [water.id]);
    expect(checks.get(water.id)).toEqual([TODAY]);
  });

  it("archives (history kept), frees the name and restores at the end", async () => {
    const [first] = await d.habits.listHabits(ana, { archived: false });
    expect(await d.habits.archiveHabit(ana, first.id)).toEqual({
      name: "Água",
    });
    expect(await names(ana)).toEqual(["Treinar"]);
    expect(
      (await d.habits.listHabits(ana, { archived: true })).map((h) => h.name),
    ).toEqual(["Água"]);
    // The name is free while archived...
    const again = await d.habits.createHabit(ana, input("Água"));
    // ...so restoring the old one now collides.
    await expect(d.habits.restoreHabit(ana, first.id)).rejects.toThrow(
      d.habits.HABIT_NAME_TAKEN,
    );
    await d.habits.deleteHabit(ana, again.id);
    await d.habits.restoreHabit(ana, first.id);
    expect(await names(ana)).toEqual(["Treinar", "Água"]);
  });

  it("refuses to mark an archived habit", async () => {
    const [, water] = await d.habits.listHabits(ana, { archived: false });
    await d.habits.archiveHabit(ana, water.id);
    await expect(
      d.habits.setHabitCheck(ana, {
        habitId: water.id,
        day: TODAY,
        done: true,
      }),
    ).rejects.toThrow(d.habits.HABIT_ARCHIVED);
    await d.habits.restoreHabit(ana, water.id);
  });

  it("deletes the habit and its marks", async () => {
    const created = await d.habits.createHabit(ana, input("Passageiro"));
    await d.habits.setHabitCheck(ana, {
      habitId: created.id,
      day: TODAY,
      done: true,
    });
    await d.habits.deleteHabit(ana, created.id);
    expect(await d.habits.getHabit(ana, created.id)).toBeNull();
    const { eq } = await import("drizzle-orm");
    const left = await db
      .select()
      .from(schema.habitChecks)
      .where(eq(schema.habitChecks.habitId, created.id));
    expect(left).toHaveLength(0);
    await expect(d.habits.deleteHabit(ana, created.id)).rejects.toThrow(
      d.habits.HABIT_NOT_FOUND,
    );
  });
});

describe("the active limit", () => {
  it("allows 12 active, refuses the 13th and the restore over the limit; archived do not count", async () => {
    await wipe("bruno");
    for (let i = 1; i <= 12; i++) {
      await d.habits.createHabit(bruno, input(`Hábito ${i}`));
    }
    await expect(
      d.habits.createHabit(bruno, input("Hábito 13")),
    ).rejects.toThrow(d.habits.HABIT_LIMIT);
    const [first] = await d.habits.listHabits(bruno, { archived: false });
    await d.habits.archiveHabit(bruno, first.id);
    const extra = await d.habits.createHabit(bruno, input("Hábito 13"));
    await expect(d.habits.restoreHabit(bruno, first.id)).rejects.toThrow(
      d.habits.HABIT_LIMIT,
    );
    await d.habits.deleteHabit(bruno, extra.id);
    await d.habits.restoreHabit(bruno, first.id);
    expect(await names(bruno)).toHaveLength(12);
    await wipe("bruno");
  });
});

describe("reorderHabits", () => {
  it("saves the new order and refuses a set that is not exactly the active ones", async () => {
    await wipe("bruno");
    const a = await d.habits.createHabit(bruno, input("A"));
    const b = await d.habits.createHabit(bruno, input("B"));
    const c = await d.habits.createHabit(bruno, input("C"));
    await d.habits.reorderHabits(bruno, [c.id, a.id, b.id]);
    expect(await names(bruno)).toEqual(["C", "A", "B"]);
    await expect(d.habits.reorderHabits(bruno, [a.id, b.id])).rejects.toThrow(
      d.habits.HABIT_ORDER_CHANGED,
    );
    await expect(
      d.habits.reorderHabits(bruno, [a.id, a.id, b.id]),
    ).rejects.toThrow(d.habits.HABIT_ORDER_CHANGED);
    await expect(
      d.habits.reorderHabits(bruno, [
        a.id,
        b.id,
        "00000000-0000-4000-8000-000000000000",
      ]),
    ).rejects.toThrow(d.habits.HABIT_ORDER_CHANGED);
    await wipe("bruno");
  });
});

describe("setHabitCheck", () => {
  it("is the desired state: repeating changes nothing", async () => {
    const h = await d.habits.createHabit(ana, input("Marcar"));
    const mark = (done: boolean, day = TODAY) =>
      d.habits.setHabitCheck(ana, { habitId: h.id, day, done });
    await mark(true);
    await mark(true);
    expect((await d.habits.loadChecks(ana, [h.id])).get(h.id)).toEqual([TODAY]);
    await mark(false);
    await mark(false);
    expect((await d.habits.loadChecks(ana, [h.id])).get(h.id)).toEqual([]);
  });

  it("refuses the future, older than 6 days and a day before it started", async () => {
    const h = await d.habits.createHabit(ana, input("Janela"));
    const mark = (day: string) =>
      d.habits.setHabitCheck(ana, { habitId: h.id, day, done: true });
    await expect(mark("2026-10-15")).rejects.toThrow(d.habits.HABIT_DAY_OUT);
    await expect(mark("2026-10-07")).rejects.toThrow(d.habits.HABIT_DAY_OUT);
    // Inside the window but before the habit existed (created today).
    await expect(mark("2026-10-08")).rejects.toThrow(/começou depois/);
    await expect(mark("2026-10-13")).rejects.toThrow(/começou depois/);
    await expect(mark(TODAY)).resolves.toBeDefined();
  });

  it("refuses a day the habit is not planned for", async () => {
    // Created today (Wednesday), only on Mondays.
    const h = await d.habits.createHabit(
      ana,
      input("Segunda", { kind: "weekdays", days: [1] }),
    );
    await expect(
      d.habits.setHabitCheck(ana, { habitId: h.id, day: TODAY, done: true }),
    ).rejects.toThrow(d.habits.HABIT_DAY_OFF);
  });

  it("lets a past day of the window be marked when the habit started before it", async () => {
    const [row] = await db
      .insert(schema.habits)
      .values({
        userId: "ana",
        name: "Antigo",
        icon: "sun",
        color: "cat-3",
        frequency: "daily",
        startsOn: "2026-09-01",
        sortOrder: 99,
      })
      .returning({ id: schema.habits.id });
    await d.habits.setHabitCheck(ana, {
      habitId: row.id,
      day: "2026-10-09",
      done: true,
    });
    expect((await d.habits.loadChecks(ana, [row.id])).get(row.id)).toEqual([
      "2026-10-09",
    ]);
  });
});

describe("isolation between accounts", () => {
  it("never reads, edits, marks, archives or deletes another person's habit", async () => {
    const [mine] = await d.habits.listHabits(ana, { archived: false });
    expect(await d.habits.getHabit(bruno, mine.id)).toBeNull();
    expect(await d.habits.habitDetail(bruno, mine.id)).toBeNull();
    const notFound = d.habits.HABIT_NOT_FOUND;
    await expect(
      d.habits.updateHabit(bruno, mine.id, input("Roubado")),
    ).rejects.toThrow(notFound);
    await expect(
      d.habits.setHabitCheck(bruno, {
        habitId: mine.id,
        day: TODAY,
        done: true,
      }),
    ).rejects.toThrow(notFound);
    await expect(d.habits.archiveHabit(bruno, mine.id)).rejects.toThrow(
      notFound,
    );
    await expect(d.habits.restoreHabit(bruno, mine.id)).rejects.toThrow(
      notFound,
    );
    await expect(d.habits.deleteHabit(bruno, mine.id)).rejects.toThrow(
      notFound,
    );
    expect(await d.habits.getHabit(ana, mine.id)).not.toBeNull();
  });

  it("refuses a mark that points at another person's habit even straight in the database", async () => {
    const [mine] = await d.habits.listHabits(ana, { archived: false });
    await expect(
      db
        .insert(schema.habitChecks)
        .values({ userId: "bruno", habitId: mine.id, day: TODAY }),
    ).rejects.toThrow();
  });

  it("lets two people have habits of the same name", async () => {
    await wipe("bruno");
    await expect(
      d.habits.createHabit(bruno, input("Treinar")),
    ).resolves.toBeDefined();
    await wipe("bruno");
  });
});

describe("overview", () => {
  it("lists today's habits and how many are pending", async () => {
    const today = await d.habits.habitsToday(ana);
    expect(today.total).toBeGreaterThan(0);
    expect(today.pending).toBeLessThanOrEqual(today.habits.length);
  });
});

describe("the reminder hour", () => {
  it("creates with an hour or without one, then changes, keeps and clears it", async () => {
    await wipe("ana");
    const withHour = await d.habits.createHabit(ana, {
      ...input("Ler"),
      reminderHour: 19,
    });
    const without = await d.habits.createHabit(ana, input("Correr"));
    expect((await d.habits.getHabit(ana, withHour.id))?.reminderHour).toBe(19);
    expect((await d.habits.getHabit(ana, without.id))?.reminderHour).toBeNull();

    await d.habits.updateHabit(ana, withHour.id, {
      ...input("Ler"),
      reminderHour: 21,
    });
    expect((await d.habits.getHabit(ana, withHour.id))?.reminderHour).toBe(21);
    // Left out (an old cached app): unchanged.
    await d.habits.updateHabit(ana, withHour.id, input("Ler mais"));
    expect(await d.habits.getHabit(ana, withHour.id)).toMatchObject({
      name: "Ler mais",
      reminderHour: 21,
    });
    await d.habits.updateHabit(ana, withHour.id, {
      ...input("Ler mais"),
      reminderHour: null,
    });
    expect(
      (await d.habits.getHabit(ana, withHour.id))?.reminderHour,
    ).toBeNull();
  });

  it("refuses an hour not offered, and the database one outside 0–23", async () => {
    await expect(
      d.habits.createHabit(ana, { ...input("Meditar"), reminderHour: 15 }),
    ).rejects.toThrow(d.habits.HABIT_REMINDER_HOUR_INVALID);
    const [mine] = await d.habits.listHabits(ana, { archived: false });
    await expect(
      d.habits.updateHabit(ana, mine.id, {
        ...input(mine.name),
        reminderHour: 7,
      }),
    ).rejects.toThrow(d.habits.HABIT_REMINDER_HOUR_INVALID);
    await expect(
      db.insert(schema.habits).values({
        userId: "ana",
        name: "Fora",
        icon: "droplet",
        color: "cat-1",
        frequency: "daily",
        startsOn: TODAY,
        reminderHour: 24,
      }),
    ).rejects.toThrow();
  });

  it("never sets the hour of another person's habit", async () => {
    const [mine] = await d.habits.listHabits(ana, { archived: false });
    await expect(
      d.habits.updateHabit(bruno, mine.id, {
        ...input("Roubado"),
        reminderHour: 20,
      }),
    ).rejects.toThrow(d.habits.HABIT_NOT_FOUND);
  });

  it("gives the job the active habits with an hour: hour and state only, the person's own", async () => {
    await wipe("ana");
    await wipe("bruno");
    const water = await d.habits.createHabit(ana, {
      ...input("Água"),
      reminderHour: 14,
    });
    // Saturday is not a weekday of this one (Wednesday is).
    await d.habits.createHabit(ana, {
      ...input("Ler", { kind: "weekdays", days: [6] }),
      reminderHour: 20,
    });
    await d.habits.createHabit(ana, input("Sem hora"));
    const archived = await d.habits.createHabit(ana, {
      ...input("Antigo"),
      reminderHour: 17,
    });
    await d.habits.archiveHabit(ana, archived.id);
    await d.habits.createHabit(bruno, {
      ...input("Do Bruno"),
      reminderHour: 22,
    });
    await d.habits.setHabitCheck(ana, {
      habitId: water.id,
      day: TODAY,
      done: true,
    });
    const list = await d.habits.habitTimeCandidates(ana);
    expect(list.sort((a, b) => a.hour - b.hour)).toEqual([
      { hour: 14, dueToday: true, doneToday: true },
      { hour: 20, dueToday: false, doneToday: false },
    ]);
    for (const candidate of list) {
      expect(Object.keys(candidate).sort()).toEqual([
        "doneToday",
        "dueToday",
        "hour",
      ]);
    }
    expect(await d.habits.habitTimeCandidates(bruno)).toEqual([
      { hour: 22, dueToday: true, doneToday: false },
    ]);
    await wipe("bruno");
  });
});

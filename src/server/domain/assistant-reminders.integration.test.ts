// The Assistente's notices against a real (in-memory) Postgres: the choice
// (defaults, upsert, the database's check), who the crons remind (a current
// consent only, devices counted by a join) and whether there is something to
// remind today.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT_CONSENT_VERSION } from "@/lib/legal/assistant-consent";
import { DEFAULT_ASSISTANT_REMINDER_SETTINGS } from "@/lib/notifications/assistant";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Modules = {
  db: typeof import("../db/client")["db"];
  schema: typeof import("../db/schema");
  reminders: typeof import("./assistant-reminders");
  context: typeof import("./context");
};
let m: Modules;

// Saturday 05/dec/2026, 20:30 in São Paulo; Thursday 03/dec at the same hour.
const SATURDAY = Date.UTC(2026, 11, 5, 23, 30);
const THURSDAY = Date.UTC(2026, 11, 3, 23, 30);
const KEYS = {
  p256dh:
    "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("../db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("../db/schema");
  const { ensureOwnerDefaults } = await import("../db/seed-defaults");
  await client.db.insert(schema.user).values([
    { id: "ana", name: "Ana", email: "ana@exemplo.com" },
    { id: "bruno", name: "Bruno", email: "bruno@exemplo.com" },
    { id: "carla", name: "Carla", email: "carla@exemplo.com" },
    { id: "davi", name: "Davi", email: "davi@exemplo.com" },
    { id: "edu", name: "Edu", email: "edu@exemplo.com", banned: true },
    { id: "fabi", name: "Fabi", email: "fabi@exemplo.com" },
  ]);
  for (const id of ["ana", "bruno", "carla", "davi", "edu", "fabi"]) {
    await ensureOwnerDefaults(id);
  }
  m = {
    db: client.db,
    schema,
    reminders: await import("./assistant-reminders"),
    context: await import("./context"),
  };
}, 120_000);

beforeEach(async () => {
  const s = m.schema;
  for (const table of [
    s.assistantReminders,
    s.assistantConsents,
    s.pushSubscriptions,
    s.moodEntries,
    s.journalEntries,
    s.habitChecks,
    s.habits,
    s.weeklyFocus,
  ]) {
    await m.db.delete(table);
  }
});

describe("the choice", () => {
  it("gives the defaults without a row, then saves and replaces the whole choice", async () => {
    const { getAssistantReminderSettings, saveAssistantReminderSettings } =
      m.reminders;
    expect(await getAssistantReminderSettings("ana")).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
    const first = {
      weeklyReview: false,
      mood: { on: true, hour: 17 },
      habits: { on: false, hour: 21 },
      journal: { on: true, hour: 22 },
    } as const;
    await saveAssistantReminderSettings("ana", first);
    expect(await getAssistantReminderSettings("ana")).toEqual(first);
    const second = {
      ...first,
      weeklyReview: true,
      mood: { on: false, hour: 14 },
    } as const;
    await saveAssistantReminderSettings("ana", second);
    expect(await getAssistantReminderSettings("ana")).toEqual(second);
    // Bruno's stays untouched.
    expect(await getAssistantReminderSettings("bruno")).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
  });

  it("the database refuses an hour outside 0–23", async () => {
    await expect(
      m.db
        .insert(m.schema.assistantReminders)
        .values({ userId: "ana", moodHour: 24 }),
    ).rejects.toThrow();
  });
});

describe("who the crons remind", () => {
  it("lists only current consents of active accounts, devices counted once each", async () => {
    const s = m.schema;
    const granted = new Date("2026-12-05T12:00:00Z");
    await m.db.insert(s.assistantConsents).values([
      { userId: "ana", version: ASSISTANT_CONSENT_VERSION, grantedAt: granted },
      {
        userId: "bruno",
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: granted,
        revokedAt: new Date("2026-12-05T13:00:00Z"),
      },
      { userId: "carla", version: "2026-01-01", grantedAt: granted },
      { userId: "edu", version: ASSISTANT_CONSENT_VERSION, grantedAt: granted },
      {
        userId: "fabi",
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: granted,
      },
    ]);
    await m.db
      .insert(s.assistantReminders)
      .values({ userId: "ana", mood: true, moodHour: 20 });
    await m.db.insert(s.pushSubscriptions).values(
      ["um", "dois"].map((name) => ({
        userId: "ana",
        endpoint: `https://web.push.apple.com/ana-${name}`,
        ...KEYS,
      })),
    );
    const list = await m.reminders.listAssistantReminderRecipients();
    expect(list).toEqual([
      {
        userId: "ana",
        settings: {
          ...DEFAULT_ASSISTANT_REMINDER_SETTINGS,
          mood: { on: true, hour: 20 },
        },
        hasDevice: true,
        hasHabitTimes: false,
      },
      // No row: the defaults; no device.
      {
        userId: "fabi",
        settings: DEFAULT_ASSISTANT_REMINDER_SETTINGS,
        hasDevice: false,
        hasHabitTimes: false,
      },
    ]);
  });

  it("knows who has an active habit with a reminder hour, no one else's", async () => {
    const s = m.schema;
    const granted = new Date("2026-12-05T12:00:00Z");
    await m.db.insert(s.assistantConsents).values(
      ["ana", "fabi"].map((userId) => ({
        userId,
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: granted,
      })),
    );
    const habit = {
      icon: "droplet",
      color: "cat-1",
      frequency: "daily",
      startsOn: "2026-11-01",
    } as const;
    await m.db.insert(s.habits).values([
      // Archived: no reminder.
      {
        ...habit,
        userId: "fabi",
        name: "Ler",
        reminderHour: 19,
        archivedAt: new Date(),
      },
      { ...habit, userId: "fabi", name: "Correr" },
      // Bruno has no consent: his habit does not reach the list.
      { ...habit, userId: "bruno", name: "Água", reminderHour: 19 },
    ]);
    const before = await m.reminders.listAssistantReminderRecipients();
    expect(before.map((r) => [r.userId, r.hasHabitTimes])).toEqual([
      ["ana", false],
      ["fabi", false],
    ]);
    await m.db
      .insert(s.habits)
      .values({ ...habit, userId: "fabi", name: "Água", reminderHour: 20 });
    const after = await m.reminders.listAssistantReminderRecipients();
    expect(after.map((r) => [r.userId, r.hasHabitTimes])).toEqual([
      ["ana", false],
      ["fabi", true],
    ]);
  });

  it("needs both flags, a notice on and a device or the bell", async () => {
    const { isAssistantReminderRecipient } = m.reminders;
    const { defaultFlags } = await import("@/lib/flags/registry");
    const recipient = {
      userId: "ana",
      settings: DEFAULT_ASSISTANT_REMINDER_SETTINGS,
      hasDevice: true,
      hasHabitTimes: false,
    };
    const flags = {
      ...defaultFlags(),
      assistente_pessoal: true,
      notificacoes_push: true,
    };
    expect(isAssistantReminderRecipient(recipient, flags)).toBe(true);
    expect(isAssistantReminderRecipient(recipient, undefined)).toBe(false);
    expect(
      isAssistantReminderRecipient(recipient, {
        ...flags,
        assistente_pessoal: false,
      }),
    ).toBe(false);
    expect(
      isAssistantReminderRecipient(recipient, {
        ...flags,
        notificacoes_push: false,
      }),
    ).toBe(false);
    const noDevice = { ...recipient, hasDevice: false };
    expect(
      isAssistantReminderRecipient(noDevice, {
        ...flags,
        central_notificacoes: false,
      }),
    ).toBe(false);
    expect(
      isAssistantReminderRecipient(noDevice, {
        ...flags,
        central_notificacoes: true,
      }),
    ).toBe(true);
    expect(
      isAssistantReminderRecipient(
        {
          ...recipient,
          settings: { ...recipient.settings, weeklyReview: false },
        },
        flags,
      ),
    ).toBe(false);
    // Every notice off, but a habit with a reminder hour.
    expect(
      isAssistantReminderRecipient(
        {
          ...recipient,
          settings: { ...recipient.settings, weeklyReview: false },
          hasHabitTimes: true,
        },
        flags,
      ),
    ).toBe(true);
  });
});

describe("whether there is something to remind", () => {
  const ctxAt = (userId: string, now: number) =>
    m.context.getUserContext(userId, { now });

  it("the mood and the Diário: only without today's entry", async () => {
    const { assistantReminderPending } = m.reminders;
    const ctx = await ctxAt("ana", SATURDAY);
    expect(await assistantReminderPending(ctx, "assistant_mood")).toBe(true);
    expect(await assistantReminderPending(ctx, "assistant_journal")).toBe(true);
    // Bruno's entries of today do not count for Ana.
    await m.db.insert(m.schema.moodEntries).values([
      { userId: "bruno", day: "2026-12-05", level: 4 },
      { userId: "ana", day: "2026-12-04", level: 4 },
    ]);
    await m.db
      .insert(m.schema.journalEntries)
      .values({ userId: "bruno", day: "2026-12-05", body: "Página" });
    expect(await assistantReminderPending(ctx, "assistant_mood")).toBe(true);
    expect(await assistantReminderPending(ctx, "assistant_journal")).toBe(true);
    await m.db
      .insert(m.schema.moodEntries)
      .values({ userId: "ana", day: "2026-12-05", level: 2 });
    await m.db
      .insert(m.schema.journalEntries)
      .values({ userId: "ana", day: "2026-12-05", body: "Página" });
    expect(await assistantReminderPending(ctx, "assistant_mood")).toBe(false);
    expect(await assistantReminderPending(ctx, "assistant_journal")).toBe(
      false,
    );
  });

  it("the habits: only while one of today is unmarked", async () => {
    const { assistantReminderPending } = m.reminders;
    const ctx = await ctxAt("ana", SATURDAY);
    expect(await assistantReminderPending(ctx, "assistant_habits")).toBe(false);
    const [habit] = await m.db
      .insert(m.schema.habits)
      .values({
        userId: "ana",
        name: "Beber água",
        icon: "droplet",
        color: "cat-1",
        frequency: "daily",
        startsOn: "2026-11-01",
      })
      .returning({ id: m.schema.habits.id });
    expect(await assistantReminderPending(ctx, "assistant_habits")).toBe(true);
    await m.db
      .insert(m.schema.habitChecks)
      .values({ userId: "ana", habitId: habit?.id ?? "", day: "2026-12-05" });
    expect(await assistantReminderPending(ctx, "assistant_habits")).toBe(false);
  });

  it("the habits: one with a reminder hour of its own is left to it", async () => {
    const { assistantReminderPending } = m.reminders;
    const ctx = await ctxAt("ana", SATURDAY);
    await m.db.insert(m.schema.habits).values({
      userId: "ana",
      name: "Beber água",
      icon: "droplet",
      color: "cat-1",
      frequency: "daily",
      startsOn: "2026-11-01",
      reminderHour: 19,
    });
    expect(await assistantReminderPending(ctx, "assistant_habits")).toBe(false);
  });

  it("the weekly review: on a weekend, until the next week's focus is chosen", async () => {
    const { assistantReminderPending } = m.reminders;
    const saturday = await ctxAt("ana", SATURDAY);
    const thursday = await ctxAt("ana", THURSDAY);
    expect(
      await assistantReminderPending(saturday, "assistant_weekly_review"),
    ).toBe(true);
    expect(
      await assistantReminderPending(thursday, "assistant_weekly_review"),
    ).toBe(false);
    // This week's focus is not the next one's.
    await m.db.insert(m.schema.weeklyFocus).values([
      { userId: "ana", weekStart: "2026-11-30", focus: "Descansar" },
      { userId: "bruno", weekStart: "2026-12-07", focus: "Correr" },
    ]);
    expect(
      await assistantReminderPending(saturday, "assistant_weekly_review"),
    ).toBe(true);
    await m.db
      .insert(m.schema.weeklyFocus)
      .values({ userId: "ana", weekStart: "2026-12-07", focus: "Ler" });
    expect(
      await assistantReminderPending(saturday, "assistant_weekly_review"),
    ).toBe(false);
  });
});

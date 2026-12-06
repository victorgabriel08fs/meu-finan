// The Assistente's consent against a real (in-memory) Postgres: granting only
// the current text, the database's own check, the counts, and a revocation
// that erases the person's records of the area (and nobody else's, nor
// anything outside it) while keeping the consent row as the record.
import { count, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSISTANT_CONSENT_OUTDATED,
  ASSISTANT_CONSENT_VERSION,
} from "@/lib/legal/assistant-consent";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Modules = {
  db: typeof import("../db/client")["db"];
  schema: typeof import("../db/schema");
  consent: typeof import("./assistant-consent");
};
let m: Modules;
let anaGoalId = "";
let createAccount: typeof import("./accounts")["createAccount"];

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("../db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("../db/schema");
  const { ensureOwnerDefaults } = await import("../db/seed-defaults");
  await client.db.insert(schema.user).values([
    { id: "ana", name: "Ana", email: "ana@exemplo.com" },
    { id: "bruno", name: "Bruno", email: "bruno@exemplo.com" },
  ]);
  for (const id of ["ana", "bruno"]) await ensureOwnerDefaults(id);
  const [goal] = await client.db
    .insert(schema.goals)
    .values({
      userId: "ana",
      name: "Viagem",
      icon: "piggy-bank",
      color: "cat-2",
      targetCents: 500_000,
    })
    .returning({ id: schema.goals.id });
  anaGoalId = goal?.id ?? "";
  m = { db: client.db, schema, consent: await import("./assistant-consent") };
  ({ createAccount } = await import("./accounts"));
}, 120_000);

/** One record of each kind of the Assistente for `userId`. */
async function seed(userId: string, financialGoalId: string | null = null) {
  const s = m.schema;
  await m.db
    .insert(s.moodEntries)
    .values({ userId, day: "2026-10-01", level: 3, note: "nota" });
  await m.db.insert(s.sleepEntries).values({
    userId,
    day: "2026-10-01",
    sleepMinutes: 420,
    sleepQuality: 4,
    energy: 3,
  });
  const [habit] = await m.db
    .insert(s.habits)
    .values({
      userId,
      name: "Beber água",
      icon: "droplet",
      color: "cat-1",
      frequency: "daily",
      startsOn: "2026-10-01",
      archivedAt: new Date(),
    })
    .returning({ id: s.habits.id });
  await m.db
    .insert(s.habitChecks)
    .values({ userId, habitId: habit?.id ?? "", day: "2026-10-01" });
  const [goal] = await m.db
    .insert(s.personalGoals)
    .values({
      userId,
      name: "Correr",
      area: "health",
      startedOn: "2026-10-01",
      financialGoalId,
    })
    .returning({ id: s.personalGoals.id });
  await m.db
    .insert(s.personalGoalSteps)
    .values({ userId, goalId: goal?.id ?? "", title: "Tênis" });
  await m.db
    .insert(s.journalEntries)
    .values({ userId, day: "2026-10-01", body: "Página" });
  await m.db
    .insert(s.weeklyFocus)
    .values({ userId, weekStart: "2026-09-28", focus: "Descansar" });
  const accountId = await createAccount(userId, {
    name: "Conta",
    type: "checking",
    initialBalanceCents: 0,
  });
  const [expense] = await m.db
    .insert(s.transactions)
    .values({
      userId,
      accountId,
      kind: "expense",
      amountCents: -2_500,
      description: "Lanche",
      occurredOn: "2026-10-01",
    })
    .returning({ id: s.transactions.id });
  await m.db
    .insert(s.impulseMarks)
    .values({ userId, transactionId: expense?.id ?? "", impulse: true });
}

async function rowsOf(
  table: "habit_checks" | "personal_goal_steps",
  userId: string,
) {
  const t =
    table === "habit_checks"
      ? m.schema.habitChecks
      : m.schema.personalGoalSteps;
  const [row] = await m.db
    .select({ total: count() })
    .from(t)
    .where(eq(t.userId, userId));
  return row?.total ?? 0;
}

const ONE_EACH = {
  moodDays: 1,
  sleepNights: 1,
  impulseMarks: 1,
  habits: 1,
  personalGoals: 1,
  journalPages: 1,
  weeklyFocus: 1,
};
const NONE = {
  moodDays: 0,
  sleepNights: 0,
  impulseMarks: 0,
  habits: 0,
  personalGoals: 0,
  journalPages: 0,
  weeklyFocus: 0,
};

beforeEach(async () => {
  const s = m.schema;
  await m.db.delete(s.assistantConsents);
  for (const table of [
    s.assistantReminders,
    s.notifications,
    s.habitChecks,
    s.habits,
    s.personalGoalSteps,
    s.personalGoals,
    s.moodEntries,
    s.sleepEntries,
    s.impulseMarks,
    s.journalEntries,
    s.weeklyFocus,
  ]) {
    await m.db.delete(table);
  }
});

describe("granting", () => {
  it("refuses another version and records the current one", async () => {
    await expect(
      m.consent.grantAssistantConsent("ana", "2020-01-01"),
    ).rejects.toThrow(ASSISTANT_CONSENT_OUTDATED);
    expect(await m.consent.getAssistantConsent("ana")).toBeNull();
    const at = new Date("2026-12-05T12:00:00Z");
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION, at);
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION, at);
    expect(await m.consent.getAssistantConsent("ana")).toEqual({
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: at,
      revokedAt: null,
    });
    expect(await m.consent.getAssistantConsent("bruno")).toBeNull();
  });

  it("clears a revocation when consenting again", async () => {
    await m.consent.grantAssistantConsent(
      "ana",
      ASSISTANT_CONSENT_VERSION,
      new Date("2026-12-05T12:00:00Z"),
    );
    await m.consent.revokeAssistantConsent(
      "ana",
      new Date("2026-12-06T12:00:00Z"),
    );
    const again = new Date("2026-12-07T12:00:00Z");
    await m.consent.grantAssistantConsent(
      "ana",
      ASSISTANT_CONSENT_VERSION,
      again,
    );
    expect(await m.consent.getAssistantConsent("ana")).toMatchObject({
      grantedAt: again,
      revokedAt: null,
    });
  });

  it("the database refuses a revocation before the consent", async () => {
    await expect(
      m.db.insert(m.schema.assistantConsents).values({
        userId: "ana",
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: new Date("2026-12-05T12:00:00Z"),
        revokedAt: new Date("2026-12-04T12:00:00Z"),
      }),
    ).rejects.toThrow();
  });
});

describe("counting and revoking", () => {
  it("counts the person's records, archived ones too", async () => {
    await seed("ana");
    expect(await m.consent.assistantDataCounts("ana")).toEqual(ONE_EACH);
    expect(await m.consent.assistantDataCounts("bruno")).toEqual(NONE);
    expect(m.consent.hasAssistantData(ONE_EACH)).toBe(true);
    expect(m.consent.hasAssistantData(NONE)).toBe(false);
  });

  it("erases only the person's records and keeps the consent row as revoked", async () => {
    await seed("ana", anaGoalId);
    await seed("bruno");
    await m.db
      .insert(m.schema.userTips)
      .values({ userId: "ana", tipId: "teste" });
    await m.consent.grantAssistantConsent(
      "ana",
      ASSISTANT_CONSENT_VERSION,
      new Date("2026-12-05T12:00:00Z"),
    );
    const at = new Date("2026-12-06T12:00:00Z");
    const result = await m.consent.revokeAssistantConsent("ana", at);
    expect(result.deleted).toEqual(ONE_EACH);
    expect(await m.consent.assistantDataCounts("ana")).toEqual(NONE);
    expect(await rowsOf("habit_checks", "ana")).toBe(0);
    expect(await rowsOf("personal_goal_steps", "ana")).toBe(0);
    expect(await m.consent.getAssistantConsent("ana")).toMatchObject({
      revokedAt: at,
    });
    // Bruno's records, Ana's financial goal and tips stay.
    expect(await m.consent.assistantDataCounts("bruno")).toEqual(ONE_EACH);
    expect(await rowsOf("habit_checks", "bruno")).toBe(1);
    expect(await rowsOf("personal_goal_steps", "bruno")).toBe(1);
    const [goal] = await m.db
      .select({ id: m.schema.goals.id })
      .from(m.schema.goals)
      .where(eq(m.schema.goals.id, anaGoalId));
    expect(goal?.id).toBe(anaGoalId);
    const tips = await m.db
      .select({ tipId: m.schema.userTips.tipId })
      .from(m.schema.userTips)
      .where(eq(m.schema.userTips.userId, "ana"));
    expect(tips.map((row) => row.tipId)).toContain("teste");

    // Again: nothing left, and the first revocation keeps its date.
    const second = await m.consent.revokeAssistantConsent(
      "ana",
      new Date("2026-12-07T12:00:00Z"),
    );
    expect(second.deleted).toEqual(NONE);
    expect(await m.consent.getAssistantConsent("ana")).toMatchObject({
      revokedAt: at,
    });
  });

  it("erases records kept without any consent", async () => {
    await seed("ana");
    const result = await m.consent.revokeAssistantConsent("ana");
    expect(result.deleted).toEqual(ONE_EACH);
    expect(await m.consent.getAssistantConsent("ana")).toBeNull();
    expect(await m.consent.assistantDataCounts("ana")).toEqual(NONE);
  });

  it("erases the person's notices of the Assistente and their settings, nothing else", async () => {
    const s = m.schema;
    const notice = (
      userId: string,
      type: "assistant_mood" | "assistant_habit_time" | "weekly_summary",
    ) => ({
      userId,
      type,
      dedupeKey: `${type}:2026-12-05`,
      payload: {
        type,
        date: "2026-12-05",
        title: "Título",
        body: "Corpo",
        url: "/inicio",
        amounts: false as const,
      },
    });
    for (const userId of ["ana", "bruno"]) {
      await m.db
        .insert(s.assistantReminders)
        .values({ userId, mood: true, moodHour: 20 });
      await m.db
        .insert(s.notifications)
        .values([
          notice(userId, "assistant_mood"),
          notice(userId, "assistant_habit_time"),
          notice(userId, "weekly_summary"),
        ]);
    }
    await m.consent.revokeAssistantConsent("ana");
    const typesOf = async (userId: string) =>
      (
        await m.db
          .select({ type: s.notifications.type })
          .from(s.notifications)
          .where(eq(s.notifications.userId, userId))
      )
        .map((row) => row.type)
        .sort();
    const settingsOf = async (userId: string) =>
      m.db
        .select({ userId: s.assistantReminders.userId })
        .from(s.assistantReminders)
        .where(eq(s.assistantReminders.userId, userId));
    expect(await typesOf("ana")).toEqual(["weekly_summary"]);
    expect(await settingsOf("ana")).toEqual([]);
    expect(await typesOf("bruno")).toEqual([
      "assistant_habit_time",
      "assistant_mood",
      "weekly_summary",
    ]);
    expect(await settingsOf("bruno")).toHaveLength(1);
  });
});

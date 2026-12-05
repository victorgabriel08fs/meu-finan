// The Assistente's notices (job "assistant") against a real (in-memory)
// Postgres, with the push service mocked, on Saturday 05/dec/2026: what is
// due by each person's own clock and time zone, once a day each, only with
// both flags and a current consent, the bell without a device, a claim given
// back when nobody got it, fixed texts that never carry what was recorded,
// and a report with counts only.
import { and, eq } from "drizzle-orm";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { ASSISTANT_CONSENT_VERSION } from "@/lib/legal/assistant-consent";
import { ASSISTANT_REMINDER_MESSAGES } from "@/lib/notifications/assistant";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));
const pushService = vi.hoisted(() => ({
  sent: [] as { endpoint: string; body: Record<string, unknown> }[],
  status: new Map<string, number>(),
}));
vi.mock("web-push", () => {
  class WebPushError extends Error {
    readonly body = "";
    constructor(
      message: string,
      readonly statusCode: number,
    ) {
      super(message);
    }
  }
  return {
    WebPushError,
    default: {
      sendNotification: async (target: { endpoint: string }, body: string) => {
        const status = pushService.status.get(target.endpoint);
        if (status) throw new WebPushError(`status ${status}`, status);
        pushService.sent.push({
          endpoint: target.endpoint,
          body: JSON.parse(body),
        });
        return { statusCode: 201, body: "", headers: {} };
      },
    },
  };
});
process.env.DATABASE_URL = "pglite:memory";
process.env.VAPID_PUBLIC_KEY =
  "BHo9sGkrAC15LBWdZf8DzB4o5Oce3K2Js_UnloBhFgaD_m5GWx-Z79ffAfiwzHG06Gyz2shMI9viJlceytrQniY";
process.env.VAPID_PRIVATE_KEY = "CirzHWrUhgY50jjnZNdG5uw85M89d44Z-b8WFvJzj2I";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  reminders: typeof import("./assistant-reminders");
};
let m: Modules;

// Saturday 05/dec/2026: 15:30 in São Paulo, 18:30 in Lisbon.
const AFTERNOON = new Date(Date.UTC(2026, 11, 5, 18, 30));
// The same Saturday, 21:30 in São Paulo (Sunday 00:30 in Lisbon).
const EVENING = new Date(Date.UTC(2026, 11, 6, 0, 30));

const KEYS = {
  p256dh:
    "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};
const endpointOf = (userId: string) => `https://web.push.apple.com/${userId}`;

const MOOD_NOTE = "Briguei no trabalho";
const JOURNAL_BODY = "Hoje chorei no ônibus";
const HABIT_NAME = "Remédio da ansiedade";

const run = (now: Date) =>
  m.reminders.sendAssistantReminders({
    now,
    deadline: Date.now() + 60_000,
  });

const sentTo = (userId: string) =>
  pushService.sent
    .filter((push) => push.endpoint === endpointOf(userId))
    .map(
      (push) =>
        push.body as { title: string; body: string; url: string; tag: string },
    );

const noticesOf = async (userId: string) =>
  (
    await m.db
      .select({
        type: m.schema.notifications.type,
        payload: m.schema.notifications.payload,
      })
      .from(m.schema.notifications)
      .where(eq(m.schema.notifications.userId, userId))
  ).sort((a, b) => a.type.localeCompare(b.type));

// Everyone has a current consent except Davi (revoked); the flags, devices
// and choices vary.
const PEOPLE = [
  "ana",
  "bruno",
  "carla",
  "davi",
  "fabi",
  "gil",
  "hugo",
  "ivo",
] as const;

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  const { ensureOwnerDefaults } = await import("./db/seed-defaults");
  const db = client.db;

  await db
    .insert(schema.user)
    .values(PEOPLE.map((id) => ({ id, name: id, email: `${id}@exemplo.com` })));
  for (const id of PEOPLE) await ensureOwnerDefaults(id);
  await db
    .update(schema.userSettings)
    .set({ timezone: "Europe/Lisbon" })
    .where(eq(schema.userSettings.userId, "gil"));

  const granted = new Date("2026-12-01T12:00:00Z");
  await db.insert(schema.assistantConsents).values(
    PEOPLE.map((userId) => ({
      userId,
      version: ASSISTANT_CONSENT_VERSION,
      grantedAt: granted,
      revokedAt: userId === "davi" ? new Date("2026-12-02T12:00:00Z") : null,
    })),
  );
  // Bruno has no assistente_pessoal; Carla no notificacoes_push; Fabi has the
  // bell and no device; Hugo neither; Ivo's device fails.
  const flags: { userId: string; key: string }[] = [];
  for (const userId of PEOPLE) {
    if (userId !== "bruno") flags.push({ userId, key: "assistente_pessoal" });
    if (userId !== "carla") flags.push({ userId, key: "notificacoes_push" });
  }
  flags.push({ userId: "fabi", key: "central_notificacoes" });
  await db
    .insert(schema.featureFlagOverrides)
    .values(flags.map((flag) => ({ ...flag, enabled: true })));
  await db.insert(schema.pushSubscriptions).values(
    PEOPLE.filter((id) => id !== "fabi" && id !== "hugo").map((userId) => ({
      userId,
      endpoint: endpointOf(userId),
      ...KEYS,
    })),
  );
  pushService.status.set(endpointOf("ivo"), 500);

  // Everyone: mood at 14h, the Diário at 21h, the weekly review on.
  await db.insert(schema.assistantReminders).values(
    PEOPLE.map((userId) => ({
      userId,
      mood: true,
      moodHour: 14,
      journal: true,
      journalHour: 21,
      habits: userId === "ana",
      habitsHour: 21,
    })),
  );
  // Ana wrote today's page and has a habit pending; Bruno recorded a mood.
  await db
    .insert(schema.journalEntries)
    .values({ userId: "ana", day: "2026-12-05", body: JOURNAL_BODY });
  await db.insert(schema.habits).values({
    userId: "ana",
    name: HABIT_NAME,
    icon: "droplet",
    color: "cat-1",
    frequency: "daily",
    startsOn: "2026-11-01",
  });
  await db
    .insert(schema.moodEntries)
    .values({ userId: "ana", day: "2026-12-04", level: 1, note: MOOD_NOTE });

  m = {
    db,
    schema,
    reminders: await import("./assistant-reminders"),
  };
}, 120_000);

beforeEach(() => {
  pushService.sent.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the Assistente's notices", () => {
  it("sends what is due by each person's clock, once a day", async () => {
    const report = await run(AFTERNOON);
    // Ana, Fabi, Gil and Ivo: both flags, a current consent, a device or the bell.
    expect(report.recipients).toBe(4);

    // 15:30 in São Paulo: the mood (14h), not yet the review (17h).
    expect(sentTo("ana").map((push) => push.tag)).toEqual(["assistente-humor"]);
    const [mood] = sentTo("ana");
    expect(mood).toMatchObject({
      ...ASSISTANT_REMINDER_MESSAGES.assistant_mood,
      tag: "assistente-humor",
    });
    expect(mood?.url).toBe("/assistente/humor");
    // 18:30 in Lisbon: the review and the mood.
    expect(sentTo("gil").map((push) => push.tag)).toEqual([
      "assistente-semana",
      "assistente-humor",
    ]);
    // Nobody without a flag, the consent or a way to receive it.
    for (const id of ["bruno", "carla", "davi", "hugo"]) {
      expect(sentTo(id), id).toEqual([]);
      expect(await noticesOf(id), id).toEqual([]);
    }
    // Fabi has no device: kept in the bell.
    expect(report.bellOnly).toBe(1);
    expect((await noticesOf("fabi")).map((row) => row.type)).toEqual([
      "assistant_mood",
    ]);
    // Ivo's device failed and he has no bell: given back for the next run.
    expect(report.undelivered).toBe(1);
    expect(await noticesOf("ivo")).toEqual([]);
    expect(report.sent).toEqual({
      assistant_weekly_review: 1,
      assistant_mood: 2,
      assistant_habits: 0,
      assistant_journal: 0,
    });
    // Only numbers in the report.
    const text = JSON.stringify(report);
    for (const id of PEOPLE) expect(text).not.toContain(`"${id}"`);

    // Again the same afternoon: nothing new.
    const again = await run(AFTERNOON);
    expect(sentTo("ana")).toHaveLength(1);
    expect(sentTo("gil")).toHaveLength(2);
    expect(again.alreadySent).toBe(4);
  });

  it("makes up the rest in the evening and skips what was done", async () => {
    const report = await run(EVENING);
    // 21:30 in São Paulo: the review; the Diário is written; a habit is
    // pending; the mood went out in the afternoon.
    expect(
      sentTo("ana")
        .map((push) => push.tag)
        .sort(),
    ).toEqual(["assistente-habitos", "assistente-semana"]);
    expect(report.nothingToSend).toBeGreaterThanOrEqual(1);
    // Midnight in Lisbon: nothing (a new day, before any hour).
    expect(sentTo("gil")).toEqual([]);
    const types = (await noticesOf("ana")).map((row) => row.type);
    expect(types).toEqual([
      "assistant_habits",
      "assistant_mood",
      "assistant_weekly_review",
    ]);
    expect(
      (await noticesOf("ana")).find((row) => row.type === "assistant_habits")
        ?.payload,
    ).toEqual({
      type: "assistant_habits",
      date: "2026-12-05",
      ...ASSISTANT_REMINDER_MESSAGES.assistant_habits,
      url: "/assistente/habitos",
      amounts: false,
    });
  });

  it("never carries what the person recorded", async () => {
    const everything = JSON.stringify([
      pushService.sent,
      await noticesOf("ana"),
    ]);
    for (const secret of [MOOD_NOTE, JOURNAL_BODY, HABIT_NAME]) {
      expect(everything).not.toContain(secret);
    }
  });

  it("stops once the consent is revoked", async () => {
    const { revokeAssistantConsent } = await import(
      "./domain/assistant-consent"
    );
    await revokeAssistantConsent("fabi");
    expect(await noticesOf("fabi")).toEqual([]);
    const report = await run(EVENING);
    expect(await noticesOf("fabi")).toEqual([]);
    expect(report.recipients).toBe(3);
    const [row] = await m.db
      .select({ userId: m.schema.assistantReminders.userId })
      .from(m.schema.assistantReminders)
      .where(and(eq(m.schema.assistantReminders.userId, "fabi")));
    expect(row).toBeUndefined();
  });
});

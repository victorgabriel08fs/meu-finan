import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MOOD_LABELS } from "@/lib/mood/levels";
import { ASSISTANT_NOTIFICATION_TYPES } from "@/server/db/schema/enums";
import {
  ASSISTANT_CRON_SLOTS,
  ASSISTANT_LATEST_HOUR,
  ASSISTANT_REMINDER_MESSAGES,
  ASSISTANT_REMINDERS,
  type AssistantReminderSettings,
  anyAssistantReminderOn,
  assistantReminderUrl,
  DEFAULT_ASSISTANT_REMINDER_SETTINGS,
  dueAssistantReminders,
  HABITS_REMINDER_HOURS,
  isAssistantCronSlot,
  isAssistantReminder,
  JOURNAL_REMINDER_HOURS,
  localHourIn,
  MOOD_REMINDER_HOURS,
  reminderHour,
  resolveAssistantReminderSettings,
  slotUtcHour,
  WEEKLY_REVIEW_REMINDER_HOUR,
} from "./assistant";
import { HABIT_TIME_NOTICE } from "./habit-times";

// Thursday 03/dec/2026; Saturday 05; Sunday 06.
const THURSDAY = "2026-12-03";
const SATURDAY = "2026-12-05";
const SUNDAY = "2026-12-06";

const ALL_ON: AssistantReminderSettings = {
  weeklyReview: true,
  mood: { on: true, hour: 14 },
  habits: { on: true, hour: 20 },
  journal: { on: true, hour: 21 },
};

const ALL_OFF: AssistantReminderSettings = {
  weeklyReview: false,
  mood: { on: false, hour: 14 },
  habits: { on: false, hour: 20 },
  journal: { on: false, hour: 21 },
};

describe("resolveAssistantReminderSettings", () => {
  it("gives the defaults without a row: only the weekly review on", () => {
    expect(resolveAssistantReminderSettings(null)).toEqual(
      DEFAULT_ASSISTANT_REMINDER_SETTINGS,
    );
    expect(DEFAULT_ASSISTANT_REMINDER_SETTINGS).toEqual({
      weeklyReview: true,
      mood: { on: false, hour: 14 },
      habits: { on: false, hour: 20 },
      journal: { on: false, hour: 21 },
    });
  });

  it("reads a row and falls back to the default hour when it is not offered", () => {
    expect(
      resolveAssistantReminderSettings({
        weeklyReview: false,
        mood: true,
        moodHour: 20,
        habits: true,
        habitsHour: 3,
        journal: false,
        journalHour: 22,
      }),
    ).toEqual({
      weeklyReview: false,
      mood: { on: true, hour: 20 },
      habits: { on: true, hour: 20 },
      journal: { on: false, hour: 22 },
    });
  });
});

describe("dueAssistantReminders", () => {
  const due = (
    settings: AssistantReminderSettings,
    localHour: number,
    todayIso = THURSDAY,
  ) => dueAssistantReminders(settings, { localHour, todayIso });

  it("sends the mood from its hour to the quiet hours", () => {
    const mood = { ...ALL_OFF, mood: { on: true, hour: 14 as const } };
    expect(due(mood, 13)).toEqual([]);
    expect(due(mood, 14)).toEqual(["assistant_mood"]);
    expect(due(mood, 22)).toEqual(["assistant_mood"]);
    expect(due(mood, 23)).toEqual([]);
  });

  it("sends the weekly review only on Saturday and Sunday from 17h", () => {
    const weekly = { ...ALL_OFF, weeklyReview: true };
    expect(due(weekly, 18, THURSDAY)).toEqual([]);
    expect(due(weekly, 16, SATURDAY)).toEqual([]);
    expect(due(weekly, 17, SATURDAY)).toEqual(["assistant_weekly_review"]);
    expect(due(weekly, 20, SUNDAY)).toEqual(["assistant_weekly_review"]);
  });

  it("never sends a notice that is off", () => {
    expect(due(ALL_OFF, 22, SATURDAY)).toEqual([]);
  });

  it("lists them in the order they are sent", () => {
    expect(due(ALL_ON, 22, SATURDAY)).toEqual([...ASSISTANT_REMINDERS]);
  });

  it("never sends before the chosen hour nor from 23h", () => {
    const settings = fc.record({
      weeklyReview: fc.boolean(),
      mood: fc.record({
        on: fc.boolean(),
        hour: fc.constantFrom(...MOOD_REMINDER_HOURS),
      }),
      habits: fc.record({
        on: fc.boolean(),
        hour: fc.constantFrom(...HABITS_REMINDER_HOURS),
      }),
      journal: fc.record({
        on: fc.boolean(),
        hour: fc.constantFrom(...JOURNAL_REMINDER_HOURS),
      }),
    });
    const day = fc
      .integer({ min: 0, max: 60 })
      .map((n) =>
        new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10),
      );
    fc.assert(
      fc.property(
        settings,
        fc.integer({ min: 0, max: 23 }),
        day,
        (s, localHour, todayIso) => {
          const list = dueAssistantReminders(s, { localHour, todayIso });
          if (localHour >= ASSISTANT_LATEST_HOUR) {
            expect(list).toEqual([]);
          }
          for (const reminder of list) {
            const hour = reminderHour(s, reminder);
            expect(hour).not.toBeNull();
            expect(localHour).toBeGreaterThanOrEqual(hour as number);
          }
        },
      ),
    );
  });
});

describe("the rest of the rules", () => {
  it("knows its types, the same as the schema's", () => {
    expect([...ASSISTANT_REMINDERS, HABIT_TIME_NOTICE]).toEqual([
      ...ASSISTANT_NOTIFICATION_TYPES,
    ]);
    expect(isAssistantReminder("assistant_mood")).toBe(true);
    expect(isAssistantReminder("weekly_summary")).toBe(false);
    expect(isAssistantReminder(3)).toBe(false);
  });

  it("accepts only the slots of the crons", () => {
    expect(isAssistantCronSlot("14")).toBe(true);
    expect(isAssistantCronSlot("22")).toBe(true);
    expect(isAssistantCronSlot("014")).toBe(false);
    expect(isAssistantCronSlot("15")).toBe(false);
    expect(isAssistantCronSlot("x")).toBe(false);
    expect(slotUtcHour(21)).toBe(0);
    expect(slotUtcHour(14)).toBe(17);
  });

  it("reads the hour in the person's time zone", () => {
    const at = Date.UTC(2026, 11, 3, 23, 30);
    expect(localHourIn(at, "America/Sao_Paulo")).toBe(20);
    expect(localHourIn(at, "Europe/Lisbon")).toBe(23);
  });

  it("says whether any notice is on", () => {
    expect(anyAssistantReminderOn(ALL_OFF)).toBe(false);
    expect(anyAssistantReminderOn(DEFAULT_ASSISTANT_REMINDER_SETTINGS)).toBe(
      true,
    );
  });

  it("leads each notice to its screen, the Diário to today's page", () => {
    expect(assistantReminderUrl("assistant_weekly_review", SATURDAY)).toBe(
      "/assistente/semana",
    );
    expect(assistantReminderUrl("assistant_mood", SATURDAY)).toBe(
      "/assistente/humor",
    );
    expect(assistantReminderUrl("assistant_habits", SATURDAY)).toBe(
      "/assistente/habitos",
    );
    expect(assistantReminderUrl("assistant_journal", SATURDAY)).toBe(
      `/assistente/diario/${SATURDAY}`,
    );
  });

  it("keeps the texts fixed: no placeholders, numbers or moods", () => {
    for (const { title, body } of Object.values(ASSISTANT_REMINDER_MESSAGES)) {
      for (const text of [title, body]) {
        expect(text).not.toMatch(/[{}\d]/);
        for (const label of Object.values(MOOD_LABELS)) {
          expect(text.toLowerCase()).not.toContain(label.toLowerCase());
        }
      }
    }
  });
});

describe("vercel.json", () => {
  const crons = (
    JSON.parse(readFileSync("vercel.json", "utf8")) as {
      crons: { path: string; schedule: string }[];
    }
  ).crons;

  it("has one daily cron per slot, at its UTC hour", () => {
    for (const slot of ASSISTANT_CRON_SLOTS) {
      expect(crons).toContainEqual({
        path: `/api/cron/assistant/${slot}`,
        schedule: `0 ${slotUtcHour(slot)} * * *`,
      });
    }
  });

  it("has a slot for every hour a person can choose", () => {
    const hours = [
      ...MOOD_REMINDER_HOURS,
      ...HABITS_REMINDER_HOURS,
      ...JOURNAL_REMINDER_HOURS,
      WEEKLY_REVIEW_REMINDER_HOUR,
    ];
    for (const hour of hours) {
      expect(ASSISTANT_CRON_SLOTS as readonly number[]).toContain(hour);
    }
  });

  it("runs every cron once a day (the Hobby plan's limit)", () => {
    for (const { schedule } of crons) {
      expect(schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
    }
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ASSISTANT_CRON_SLOTS } from "./assistant";
import {
  DEFAULT_HABIT_REMINDER_HOUR,
  dueHabitTime,
  HABIT_REMINDER_HOURS,
  HABIT_TIME_NOTICES_PER_DAY,
  type HabitTimeCandidate,
  habitReminderRange,
  habitReminderWindow,
  habitTimeDedupeKey,
  habitTimeKeyHour,
  habitTimeMessage,
  isHabitReminderHour,
} from "./habit-times";

const habit = (
  hour: number,
  state: Partial<HabitTimeCandidate> = {},
): HabitTimeCandidate => ({ hour, dueToday: true, doneToday: false, ...state });

describe("the hours", () => {
  it("are the crons' hours, and nothing else is one", () => {
    expect(HABIT_REMINDER_HOURS).toBe(ASSISTANT_CRON_SLOTS);
    expect(isHabitReminderHour(DEFAULT_HABIT_REMINDER_HOUR)).toBe(true);
    for (const hour of HABIT_REMINDER_HOURS) {
      expect(isHabitReminderHour(hour)).toBe(true);
    }
    expect(isHabitReminderHour(15)).toBe(false);
    expect(isHabitReminderHour("19")).toBe(false);
    expect(isHabitReminderHour(null)).toBe(false);
    expect(isHabitReminderHour(19.5)).toBe(false);
  });

  it("say when the notice arrives", () => {
    expect(habitReminderWindow(19)).toBe("Chega entre 19h e 20h");
    expect(habitReminderWindow(22)).toBe("Chega entre 22h e 23h");
    expect(habitReminderRange(14)).toBe("entre 14h e 15h");
  });
});

describe("dueHabitTime", () => {
  const at = (localHour: number, sentHours: number[] = []) => ({
    localHour,
    sentHours,
  });

  it("nothing before the hour; at the hour, one", () => {
    expect(dueHabitTime([habit(19)], at(18))).toBeNull();
    expect(dueHabitTime([habit(19)], at(19))).toEqual({ hour: 19, count: 1 });
    expect(dueHabitTime([habit(19)], at(21))).toEqual({ hour: 19, count: 1 });
  });

  it("nothing for a habit done today or not for today", () => {
    expect(dueHabitTime([habit(19, { doneToday: true })], at(20))).toBeNull();
    expect(dueHabitTime([habit(19, { dueToday: false })], at(20))).toBeNull();
  });

  it("groups the habits due together under the latest hour", () => {
    expect(dueHabitTime([habit(14), habit(17)], at(17))).toEqual({
      hour: 17,
      count: 2,
    });
    expect(dueHabitTime([habit(14), habit(17), habit(20)], at(17))).toEqual({
      hour: 17,
      count: 2,
    });
  });

  it("an hour already reminded covers the earlier ones", () => {
    expect(dueHabitTime([habit(14), habit(17)], at(19, [17]))).toBeNull();
    expect(dueHabitTime([habit(19), habit(20)], at(20, [19]))).toEqual({
      hour: 20,
      count: 1,
    });
  });

  it("nothing once the day's limit is reached, nor from 23h on", () => {
    expect(
      dueHabitTime(
        [habit(22)],
        at(22, [14, 17, 19].slice(0, HABIT_TIME_NOTICES_PER_DAY)),
      ),
    ).toBeNull();
    expect(dueHabitTime([habit(22)], at(23))).toBeNull();
  });

  const candidates = fc.array(
    fc.record({
      hour: fc.integer({ min: 0, max: 23 }),
      dueToday: fc.boolean(),
      doneToday: fc.boolean(),
    }),
    { maxLength: 8 },
  );
  const sent = fc.uniqueArray(fc.integer({ min: 0, max: 23 }), {
    maxLength: 4,
  });

  it("never names an hour still to come or one already covered", () => {
    fc.assert(
      fc.property(
        candidates,
        fc.integer({ min: 0, max: 23 }),
        sent,
        (list, localHour, sentHours) => {
          const due = dueHabitTime(list, { localHour, sentHours });
          if (due === null) return;
          expect(due.hour).toBeLessThanOrEqual(localHour);
          expect(due.hour).toBeGreaterThan(Math.max(-1, ...sentHours));
          expect(due.count).toBeGreaterThan(0);
          expect(sentHours.length).toBeLessThan(HABIT_TIME_NOTICES_PER_DAY);
          expect(localHour).toBeLessThan(23);
        },
      ),
    );
  });

  it("asked again after sending, has nothing", () => {
    fc.assert(
      fc.property(
        candidates,
        fc.integer({ min: 0, max: 23 }),
        sent,
        (list, localHour, sentHours) => {
          const due = dueHabitTime(list, { localHour, sentHours });
          if (due === null) return;
          expect(
            dueHabitTime(list, {
              localHour,
              sentHours: [...sentHours, due.hour],
            }),
          ).toBeNull();
        },
      ),
    );
  });
});

describe("keys and texts", () => {
  it("round-trips the hour through the key, only for the same day", () => {
    const key = habitTimeDedupeKey("2026-12-06", 19);
    expect(key).toBe("assistant_habit_time:2026-12-06:19");
    expect(habitTimeKeyHour(key, "2026-12-06")).toBe(19);
    expect(habitTimeKeyHour(key, "2026-12-05")).toBeNull();
    expect(
      habitTimeKeyHour("assistant_habits:2026-12-06", "2026-12-06"),
    ).toBeNull();
    expect(
      habitTimeKeyHour("assistant_habit_time:2026-12-06:x", "2026-12-06"),
    ).toBeNull();
    expect(
      habitTimeKeyHour("assistant_habit_time:2026-12-06:24", "2026-12-06"),
    ).toBeNull();
  });

  it("never names the habit", () => {
    expect(habitTimeMessage(1)).toEqual({
      title: "Hora do seu hábito",
      body: "Quando der, é só marcar por aqui.",
    });
    expect(habitTimeMessage(3)).toEqual({
      title: "Hora dos seus hábitos",
      body: "São 3 para agora. Quando der, é só marcar por aqui.",
    });
  });
});

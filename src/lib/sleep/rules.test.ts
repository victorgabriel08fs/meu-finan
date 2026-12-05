import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkInSteps,
  formatSleepAverage,
  formatSleepDelta,
  formatSleepDuration,
  isSleepMinutes,
  nearestSleepLevel,
  SLEEP_MAX_MINUTES,
  sleepDurationSpoken,
  stepSleepMinutes,
} from "./rules";

describe("sleep durations", () => {
  it("formats hours and minutes as pt-BR", () => {
    expect(formatSleepDuration(0)).toBe("0h");
    expect(formatSleepDuration(30)).toBe("0h30");
    expect(formatSleepDuration(60)).toBe("1h");
    expect(formatSleepDuration(420)).toBe("7h");
    expect(formatSleepDuration(450)).toBe("7h30");
    expect(formatSleepDuration(960)).toBe("16h");
  });

  it("rounds an average to 5 minutes", () => {
    expect(formatSleepAverage(437)).toBe("7h15");
    expect(formatSleepAverage(421)).toBe("7h");
    expect(formatSleepAverage(425.5)).toBe("7h05");
  });

  it("says a difference in minutes under an hour", () => {
    expect(formatSleepDelta(40)).toBe("40 min");
    expect(formatSleepDelta(-40)).toBe("40 min");
    expect(formatSleepDelta(60)).toBe("1h");
    expect(formatSleepDelta(70)).toBe("1h10");
  });

  it("spells the value for a screen reader", () => {
    expect(sleepDurationSpoken(450)).toBe("7 horas e 30 minutos");
    expect(sleepDurationSpoken(420)).toBe("7 horas");
    expect(sleepDurationSpoken(60)).toBe("1 hora");
    expect(sleepDurationSpoken(30)).toBe("30 minutos");
    expect(sleepDurationSpoken(0)).toBe("0 horas");
  });

  it("accepts only half hours from 0 to 16h", () => {
    expect(isSleepMinutes(0)).toBe(true);
    expect(isSleepMinutes(450)).toBe(true);
    expect(isSleepMinutes(960)).toBe(true);
    for (const bad of [45, -30, 990, 7.5, Number.NaN, "420"]) {
      expect(isSleepMinutes(bad)).toBe(false);
    }
  });

  it("keeps a step within the limits", () => {
    expect(stepSleepMinutes(0, -30)).toBe(0);
    expect(stepSleepMinutes(SLEEP_MAX_MINUTES, 30)).toBe(SLEEP_MAX_MINUTES);
    expect(stepSleepMinutes(420, 30)).toBe(450);
  });

  it("picks the nearest level of an average", () => {
    expect(nearestSleepLevel(3.4)).toBe(3);
    expect(nearestSleepLevel(3.5)).toBe(4);
    expect(nearestSleepLevel(0.2)).toBe(1);
    expect(nearestSleepLevel(9)).toBe(5);
  });
});

describe("checkInSteps", () => {
  const both = { moodPending: true, sleepPending: true };
  it("asks nothing before 5h, the night from 5h, the mood first from 14h", () => {
    expect(checkInSteps({ localHour: 4, ...both })).toEqual([]);
    expect(checkInSteps({ localHour: 5, ...both })).toEqual(["sleep"]);
    expect(checkInSteps({ localHour: 13, ...both })).toEqual(["sleep"]);
    expect(checkInSteps({ localHour: 14, ...both })).toEqual(["mood", "sleep"]);
    expect(checkInSteps({ localHour: 23, ...both })).toEqual(["mood", "sleep"]);
  });

  it("asks only what is missing", () => {
    expect(
      checkInSteps({ localHour: 15, moodPending: false, sleepPending: true }),
    ).toEqual(["sleep"]);
    expect(
      checkInSteps({ localHour: 15, moodPending: true, sleepPending: false }),
    ).toEqual(["mood"]);
    expect(
      checkInSteps({ localHour: 9, moodPending: true, sleepPending: false }),
    ).toEqual([]);
  });

  it("never asks the mood before 14h nor anything before 5h", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        fc.boolean(),
        fc.boolean(),
        (localHour, moodPending, sleepPending) => {
          const steps = checkInSteps({ localHour, moodPending, sleepPending });
          if (localHour < 14) expect(steps).not.toContain("mood");
          if (localHour < 5) expect(steps).toEqual([]);
        },
      ),
    );
  });
});

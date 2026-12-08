import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_IDLE_LOCK_MINUTES,
  effectiveIdleMinutes,
  IDLE_LOCK_MINUTES,
  IDLE_LOCK_OFF,
  idleLockChoiceLabel,
  idleLockLabel,
  idleRemainingMs,
  lastActivityOf,
  pulseIntervalMs,
  shouldTouchActivity,
  toIdleLockChoice,
  touchIntervalMs,
  unlockPath,
} from "./idle-lock";

const NOW = new Date("2026-12-03T12:00:00Z");
const MINUTE = 60_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe("idleRemainingMs", () => {
  it("counts down from the last activity", () => {
    expect(
      idleRemainingMs({
        lastActiveAt: ago(5 * MINUTE),
        createdAt: ago(60 * MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBe(10 * MINUTE);
    expect(
      idleRemainingMs({
        lastActiveAt: ago(15 * MINUTE),
        createdAt: ago(60 * MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBe(0);
  });

  it("falls back to the session's creation without an activity", () => {
    expect(
      lastActivityOf({ lastActiveAt: null, createdAt: ago(MINUTE) }),
    ).toEqual(ago(MINUTE));
    expect(
      idleRemainingMs({
        lastActiveAt: null,
        createdAt: ago(20 * MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBeLessThan(0);
  });

  it("treats a slightly future activity as now and fails closed beyond it", () => {
    expect(
      idleRemainingMs({
        lastActiveAt: ago(-30_000),
        createdAt: ago(MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBe(15 * MINUTE);
    expect(
      idleRemainingMs({
        lastActiveAt: ago(-2 * MINUTE),
        createdAt: ago(MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBe(0);
  });

  it("locks an invalid date", () => {
    expect(
      idleRemainingMs({
        lastActiveAt: "não é data",
        createdAt: ago(MINUTE),
        now: NOW,
        minutes: 15,
      }),
    ).toBe(0);
  });

  it("never exceeds the window and only shrinks as time passes", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -60_000, max: 10 * 60 * MINUTE }),
        fc.integer({ min: 0, max: 60 * MINUTE }),
        fc.constantFrom(...IDLE_LOCK_MINUTES),
        (age, later, minutes) => {
          const input = {
            lastActiveAt: ago(age),
            createdAt: ago(age + MINUTE),
            minutes,
          };
          const first = idleRemainingMs({ ...input, now: NOW });
          const second = idleRemainingMs({
            ...input,
            now: new Date(NOW.getTime() + later),
          });
          expect(first).toBeLessThanOrEqual(minutes * MINUTE);
          expect(second).toBeLessThanOrEqual(first);
        },
      ),
    );
  });
});

describe("shouldTouchActivity", () => {
  it("writes at most every 30 seconds", () => {
    expect(shouldTouchActivity(null, NOW)).toBe(true);
    expect(shouldTouchActivity(ago(29_999), NOW)).toBe(false);
    expect(shouldTouchActivity(ago(30_000), NOW)).toBe(true);
  });
});

describe("choices", () => {
  it("accepts only the offered times", () => {
    expect(DEFAULT_IDLE_LOCK_MINUTES).toBe(15);
    expect(toIdleLockChoice(1)).toBe(1);
    expect(toIdleLockChoice(5)).toBe(5);
    expect(toIdleLockChoice(60)).toBe(60);
    expect(toIdleLockChoice(240)).toBe(240);
    expect(toIdleLockChoice(0)).toBe(IDLE_LOCK_OFF);
    expect(toIdleLockChoice(7)).toBe(15);
    expect(toIdleLockChoice("30")).toBe(15);
    expect(toIdleLockChoice(null)).toBe(15);
  });

  it("never turns on a lock set to Nunca, whatever the cap", () => {
    expect(effectiveIdleMinutes(IDLE_LOCK_OFF, null)).toBeNull();
    expect(effectiveIdleMinutes(IDLE_LOCK_OFF, 20)).toBeNull();
  });

  it("lets the environment's cap only shorten", () => {
    expect(effectiveIdleMinutes(15, null)).toBe(15);
    expect(effectiveIdleMinutes(15, 30)).toBe(0.5);
    expect(effectiveIdleMinutes(5, 3600)).toBe(5);
    fc.assert(
      fc.property(
        fc.constantFrom(...IDLE_LOCK_MINUTES),
        fc.integer({ min: 10, max: 3600 }),
        (chosen, cap) => {
          expect(effectiveIdleMinutes(chosen, cap)).toBeLessThanOrEqual(chosen);
        },
      ),
    );
  });

  it("names the time", () => {
    expect(idleLockLabel(5)).toBe("5 minutos");
    expect(idleLockLabel(15)).toBe("15 minutos");
    expect(idleLockLabel(30)).toBe("30 minutos");
    expect(idleLockLabel(60)).toBe("1 hora");
    expect(idleLockLabel(1)).toBe("1 minuto");
    expect(idleLockLabel(240)).toBe("4 horas");
    expect(idleLockLabel(0.5)).toBe("30 segundos");
  });

  it("names the chips", () => {
    expect(idleLockChoiceLabel(1)).toBe("1 min");
    expect(idleLockChoiceLabel(30)).toBe("30 min");
    expect(idleLockChoiceLabel(60)).toBe("1 hora");
    expect(idleLockChoiceLabel(240)).toBe("4 horas");
    expect(idleLockChoiceLabel(IDLE_LOCK_OFF)).toBe("Nunca");
  });

  it("pulses less often than the server writes, even at 1 minute", () => {
    expect(pulseIntervalMs(1)).toBeGreaterThan(touchIntervalMs(1));
  });
});

describe("unlockPath", () => {
  it("encodes the way back", () => {
    expect(unlockPath("/extrato?mes=2026-12")).toBe(
      "/desbloquear?voltar=%2Fextrato%3Fmes%3D2026-12",
    );
  });
});

describe("pulse and touch intervals", () => {
  it("keep the defaults for the offered times and shrink for a short window", () => {
    expect(pulseIntervalMs(15)).toBe(60_000);
    expect(touchIntervalMs(15)).toBe(30_000);
    expect(touchIntervalMs(null)).toBe(30_000);
    expect(pulseIntervalMs(0.5)).toBe(10_000);
    expect(touchIntervalMs(0.5)).toBe(7_500);
  });

  it("write every pulse, so someone using the app never locks", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 10 / 60, max: 60, noNaN: true }),
        (minutes) => {
          expect(pulseIntervalMs(minutes)).toBeGreaterThan(
            touchIntervalMs(minutes),
          );
          expect(pulseIntervalMs(minutes)).toBeLessThan(minutes * MINUTE);
        },
      ),
    );
  });
});

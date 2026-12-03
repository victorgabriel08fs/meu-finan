import { describe, expect, it } from "vitest";
import {
  isMoodCheckInTime,
  isMoodLevel,
  MOOD_LABELS,
  MOOD_LEVELS,
  normalizeMoodNote,
} from "./levels";

describe("mood levels", () => {
  it("has a label for each of the five levels", () => {
    expect(MOOD_LEVELS.map((level) => MOOD_LABELS[level])).toEqual([
      "Muito mal",
      "Mal",
      "Mais ou menos",
      "Bem",
      "Muito bem",
    ]);
  });

  it("recognizes only the integer levels 1 to 5", () => {
    expect(isMoodLevel(1)).toBe(true);
    expect(isMoodLevel(5)).toBe(true);
    for (const value of [0, 6, 2.5, "3", null, undefined]) {
      expect(isMoodLevel(value)).toBe(false);
    }
  });
});

describe("normalizeMoodNote", () => {
  it("trims and collapses spaces, and turns empty into null", () => {
    expect(normalizeMoodNote("  dia   longo \n no trabalho ")).toBe(
      "dia longo no trabalho",
    );
    expect(normalizeMoodNote("   ")).toBeNull();
    expect(normalizeMoodNote("")).toBeNull();
    expect(normalizeMoodNote(null)).toBeNull();
    expect(normalizeMoodNote(undefined)).toBeNull();
  });
});

describe("isMoodCheckInTime", () => {
  const sp = "America/Sao_Paulo";
  it("asks from 14h local time to the end of the day", () => {
    // 16:59 UTC = 13:59 in São Paulo (UTC-3).
    expect(isMoodCheckInTime(Date.UTC(2026, 11, 3, 16, 59), sp)).toBe(false);
    expect(isMoodCheckInTime(Date.UTC(2026, 11, 3, 17, 0), sp)).toBe(true);
    expect(isMoodCheckInTime(Date.UTC(2026, 11, 4, 2, 59), sp)).toBe(true);
    // Midnight to the morning: not yet.
    expect(isMoodCheckInTime(Date.UTC(2026, 11, 4, 3, 0), sp)).toBe(false);
    expect(isMoodCheckInTime(Date.UTC(2026, 11, 4, 12, 0), sp)).toBe(false);
  });

  it("uses the person's time zone", () => {
    const at = Date.UTC(2026, 11, 3, 15, 0); // 12h in São Paulo, 15h in Lisbon
    expect(isMoodCheckInTime(at, sp)).toBe(false);
    expect(isMoodCheckInTime(at, "Europe/Lisbon")).toBe(true);
  });
});

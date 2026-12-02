import { describe, expect, it } from "vitest";
import {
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

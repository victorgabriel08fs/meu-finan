import { describe, expect, it } from "vitest";
import {
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  ringDashOffset,
  staggerDelay,
} from "./motion";

describe("staggerDelay", () => {
  it("grows by step and stops at the cap", () => {
    expect(staggerDelay(0, LIST_STAGGER_MS, LIST_STAGGER_MAX)).toBe(0);
    expect(staggerDelay(2, LIST_STAGGER_MS, LIST_STAGGER_MAX)).toBeCloseTo(
      0.06,
    );
    expect(staggerDelay(29, LIST_STAGGER_MS, LIST_STAGGER_MAX)).toBeCloseTo(
      staggerDelay(LIST_STAGGER_MAX, LIST_STAGGER_MS, LIST_STAGGER_MAX),
    );
  });
});

describe("ringDashOffset", () => {
  it("is the whole length at 0 and nothing at 1, clamped outside", () => {
    expect(ringDashOffset(100, 0)).toBe(100);
    expect(ringDashOffset(100, 1)).toBe(0);
    expect(ringDashOffset(100, 0.25)).toBe(75);
    expect(ringDashOffset(100, -2)).toBe(100);
    expect(ringDashOffset(100, 3)).toBe(0);
    expect(ringDashOffset(100, Number.NaN)).toBe(100);
  });
});

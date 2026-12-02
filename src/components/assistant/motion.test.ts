import { describe, expect, it } from "vitest";
import { LIST_STAGGER_MAX, LIST_STAGGER_MS, staggerDelay } from "./motion";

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

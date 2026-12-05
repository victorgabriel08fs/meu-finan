import { describe, expect, it } from "vitest";
import {
  CONSENT_NUDGE_PX,
  celebrationSparks,
  LIST_STAGGER_MAX,
  LIST_STAGGER_MS,
  nudgeKeyframes,
  ringDashOffset,
  staggerDelay,
  tabDirection,
  tabIndexOf,
  weekDirection,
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

describe("celebrationSparks", () => {
  it("spreads n sparks on the radius, deterministically, at distinct angles", () => {
    const sparks = celebrationSparks(8, 36);
    expect(sparks).toHaveLength(8);
    expect(sparks[0]).toEqual({ x: 0, y: -36, delay: 0 });
    for (const spark of sparks) {
      expect(Math.hypot(spark.x, spark.y)).toBeCloseTo(36, 1);
    }
    const angles = new Set(
      sparks.map((s) => Math.round(Math.atan2(s.y, s.x) * 1000)),
    );
    expect(angles.size).toBe(8);
    expect(celebrationSparks(8, 36)).toEqual(sparks);
    expect(sparks[7].delay).toBeGreaterThan(sparks[0].delay);
    expect(celebrationSparks(0, 36)).toEqual([]);
  });
});

describe("tabs", () => {
  const hrefs = ["/a", "/a/b", "/a/c"];
  it("tabIndexOf", () => {
    expect(tabIndexOf(hrefs, "/a")).toBe(0);
    expect(tabIndexOf(hrefs, "/a/c/x")).toBe(2);
    expect(tabIndexOf(hrefs, "/z")).toBeNull();
  });
  it("tabDirection", () => {
    expect(tabDirection(0, 2)).toBe(1);
    expect(tabDirection(2, 0)).toBe(-1);
    expect(tabDirection(1, 1)).toBe(0);
    expect(tabDirection(null, 1)).toBe(0);
  });
});

describe("weekDirection", () => {
  it("points to the side the week lies on", () => {
    expect(weekDirection("2026-11-23", "2026-11-30")).toBe(1);
    expect(weekDirection("2026-11-30", "2026-11-23")).toBe(-1);
    expect(weekDirection("2026-11-30", "2026-11-30")).toBe(0);
    expect(weekDirection(null, "2026-11-30")).toBe(0);
  });
});

describe("nudgeKeyframes", () => {
  it("shakes three times and comes back to rest", () => {
    const frames = nudgeKeyframes(CONSENT_NUDGE_PX);
    expect(frames[0]).toBe(0);
    expect(frames.at(-1)).toBe(0);
    expect(frames.filter((x) => x === CONSENT_NUDGE_PX)).toHaveLength(3);
    expect(Math.max(...frames.map(Math.abs))).toBe(CONSENT_NUDGE_PX);
  });
});

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canMoveHabit, moveHabit } from "./order";

describe("habit order", () => {
  it("moves up and down, never past the ends", () => {
    const ids = ["a", "b", "c"];
    expect(moveHabit(ids, "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveHabit(ids, "b", "down")).toEqual(["a", "c", "b"]);
    expect(canMoveHabit(ids, "a", "up")).toBe(false);
    expect(canMoveHabit(ids, "c", "down")).toBe(false);
    expect(moveHabit(ids, "a", "up")).toEqual(ids);
  });

  it("keeps the same set", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.string({ minLength: 1 }), { minLength: 1 }),
        fc.nat(),
        fc.constantFrom("up" as const, "down" as const),
        (ids, at, dir) => {
          const moved = moveHabit(ids, ids[at % ids.length], dir);
          expect([...moved].sort()).toEqual([...ids].sort());
        },
      ),
    );
  });
});

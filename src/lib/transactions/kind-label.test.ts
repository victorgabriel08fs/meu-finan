import { describe, expect, it } from "vitest";
import { adjustmentIcon, adjustmentLabel } from "./kind-label";

describe("adjustment label", () => {
  it("names a goal contribution apart from a balance adjustment", () => {
    expect(adjustmentLabel("g1")).toBe("Aporte em meta");
    expect(adjustmentIcon("g1")).toBe("piggy-bank");
    for (const none of [null, undefined]) {
      expect(adjustmentLabel(none)).toBe("Ajuste de saldo");
      expect(adjustmentIcon(none)).toBe("scale");
    }
  });
});

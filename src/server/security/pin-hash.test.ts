import { describe, expect, it } from "vitest";
import { hashPin, isCurrentPinHash, verifyPin } from "./pin-hash";

const SECRET = "test-secret-0123456789abcdef0123456789";
const OTHER = "another-secret-0123456789abcdef012345";

describe("pin hash", () => {
  it("round-trips, with a fresh salt each time and never the PIN in the text", async () => {
    const first = await hashPin("lia", "731946", SECRET);
    const second = await hashPin("lia", "731946", SECRET);
    expect(first).toMatch(/^v1\$[0-9a-f]{8}\$32768\$8\$1\$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("731946");
    expect(isCurrentPinHash(first, SECRET)).toBe(true);
    expect(await verifyPin("lia", "731946", first, SECRET)).toBe("match");
    expect(await verifyPin("lia", "731947", first, SECRET)).toBe("mismatch");
  });

  it("binds the hash to the user", async () => {
    const stored = await hashPin("lia", "731946", SECRET);
    expect(await verifyPin("ana", "731946", stored, SECRET)).toBe("mismatch");
  });

  it("is stale under another secret or with an unknown format", async () => {
    const stored = await hashPin("lia", "731946", SECRET);
    expect(isCurrentPinHash(stored, OTHER)).toBe(false);
    expect(await verifyPin("lia", "731946", stored, OTHER)).toBe("stale");
    for (const bad of [
      "",
      "731946",
      stored.replace(/^v1/, "v2"),
      stored.replace("$32768$", "$1000$"),
      stored.split("$").slice(0, 6).join("$"),
      `${stored}$x`,
    ]) {
      expect(isCurrentPinHash(bad, SECRET)).toBe(false);
      expect(await verifyPin("lia", "731946", bad, SECRET)).toBe("stale");
    }
  });
});

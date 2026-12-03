import { describe, expect, it } from "vitest";
import { hasUserVerification } from "./passkey-uv";

/** Authenticator data with the given flags byte, base64url. */
const data = (flags: number, length = 37) => {
  const bytes = Buffer.alloc(length);
  if (length > 32) bytes[32] = flags;
  return bytes.toString("base64url");
};

describe("hasUserVerification", () => {
  it("reads the UV bit of the flags", () => {
    expect(hasUserVerification(data(0x01))).toBe(false);
    expect(hasUserVerification(data(0x05))).toBe(true);
    expect(hasUserVerification(data(0x45, 80))).toBe(true);
  });

  it("refuses anything malformed", () => {
    expect(hasUserVerification(data(0x05, 36))).toBe(false);
    expect(hasUserVerification(undefined)).toBe(false);
    expect(hasUserVerification(42)).toBe(false);
    expect(hasUserVerification("")).toBe(false);
    expect(hasUserVerification("não é base64!")).toBe(false);
  });
});

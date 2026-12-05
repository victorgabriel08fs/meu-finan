import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ASSISTANT_CONSENT_VERSION,
  hasActiveAssistantConsent,
  matchesRevokeWord,
  needsAssistantConsent,
} from "./assistant-consent";
import { isLegalVersion } from "./version";

const granted = new Date("2026-12-05T12:00:00Z");

describe("needsAssistantConsent", () => {
  it("asks without a consent, after a revocation and for an older version", () => {
    expect(needsAssistantConsent(null)).toBe(true);
    expect(
      needsAssistantConsent({
        version: ASSISTANT_CONSENT_VERSION,
        grantedAt: granted,
        revokedAt: granted,
      }),
    ).toBe(true);
    expect(
      needsAssistantConsent({
        version: "2020-01-01",
        grantedAt: granted,
        revokedAt: null,
      }),
    ).toBe(true);
  });

  it("does not ask for the current or a newer version", () => {
    for (const version of [ASSISTANT_CONSENT_VERSION, "2099-12-31"]) {
      expect(
        needsAssistantConsent({ version, grantedAt: granted, revokedAt: null }),
      ).toBe(false);
    }
  });
});

describe("hasActiveAssistantConsent", () => {
  it("is active while not revoked, whatever the version", () => {
    expect(hasActiveAssistantConsent(null)).toBe(false);
    expect(
      hasActiveAssistantConsent({
        version: "2020-01-01",
        grantedAt: granted,
        revokedAt: null,
      }),
    ).toBe(true);
  });

  it("never counts a revoked consent", () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date("2020-01-01"), max: new Date("2040-12-31") }),
        fc.constantFrom("2020-01-01", ASSISTANT_CONSENT_VERSION, "2099-12-31"),
        (revokedAt, version) => {
          const consent = { version, grantedAt: granted, revokedAt };
          expect(hasActiveAssistantConsent(consent)).toBe(false);
          expect(needsAssistantConsent(consent)).toBe(true);
        },
      ),
    );
  });
});

describe("matchesRevokeWord", () => {
  it("takes the word in any case, with spaces around it", () => {
    expect(matchesRevokeWord(" Apagar ")).toBe(true);
    expect(matchesRevokeWord("APAGAR")).toBe(true);
    expect(matchesRevokeWord("apagar.")).toBe(false);
    expect(matchesRevokeWord("apagár")).toBe(false);
    expect(matchesRevokeWord("")).toBe(false);
  });
});

it("the version is a real day", () => {
  expect(isLegalVersion(ASSISTANT_CONSENT_VERSION)).toBe(true);
});

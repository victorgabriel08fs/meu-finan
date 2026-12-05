// The Assistente's consent actions and gate against a real (in-memory)
// Postgres: granting needs the flag and the current text, revoking needs
// neither the flag nor a consent, takes the typed word, refuses a locked
// session and is throttled; always the signed-in person.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSISTANT_CONSENT_CHECK,
  ASSISTANT_CONSENT_OUTDATED,
  ASSISTANT_CONSENT_VERSION,
  ASSISTANT_REVOKE_MISMATCH,
} from "@/lib/legal/assistant-consent";
import { SESSION_LOCKED_MESSAGE } from "@/lib/security/idle-lock";

vi.mock("server-only", () => ({}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  refresh,
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
}));
const signedIn = vi.hoisted(() => ({ id: "ana", locked: false }));
vi.mock("@/server/dal", async () => {
  const { DomainError } = await import("@/server/domain/errors");
  const { SESSION_LOCKED_MESSAGE: locked } = await import(
    "@/lib/security/idle-lock"
  );
  return {
    requireUser: async () => {
      if (signedIn.locked) throw new DomainError(locked);
      return {
        id: signedIn.id,
        name: signedIn.id,
        email: `${signedIn.id}@exemplo.com`,
        role: "user",
      };
    },
    getAdmin: async () => null,
    getSession: async () => null,
  };
});
process.env.DATABASE_URL = "pglite:memory";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  actions: typeof import("./actions/assistant-consent");
  consent: typeof import("./domain/assistant-consent");
  gate: typeof import("./assistant-gate");
};
let m: Modules;

const OFF = "O Assistente não está disponível.";

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  await client.db.insert(schema.user).values([
    { id: "ana", name: "Ana", email: "ana@exemplo.com" },
    { id: "bruno", name: "Bruno", email: "bruno@exemplo.com" },
  ]);
  m = {
    db: client.db,
    schema,
    actions: await import("./actions/assistant-consent"),
    consent: await import("./domain/assistant-consent"),
    gate: await import("./assistant-gate"),
  };
}, 120_000);

beforeEach(async () => {
  signedIn.id = "ana";
  signedIn.locked = false;
  refresh.mockClear();
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.assistantConsents);
  await m.db.delete(m.schema.moodEntries);
  await m.db.delete(m.schema.rateLimit);
  await m.db
    .insert(m.schema.featureFlagOverrides)
    .values({ userId: "ana", key: "assistente_pessoal", enabled: true });
});

const grant = (input: { version: string; accepted: boolean }) =>
  m.actions.grantAssistantConsentAction(input as never);

describe("granting", () => {
  it("refuses without the flag", async () => {
    signedIn.id = "bruno";
    const result = await grant({
      version: ASSISTANT_CONSENT_VERSION,
      accepted: true,
    });
    expect(result?.serverError).toBe(OFF);
    expect(await m.consent.getAssistantConsent("bruno")).toBeNull();
  });

  it("asks for the box and the current text", async () => {
    const unticked = await grant({
      version: ASSISTANT_CONSENT_VERSION,
      accepted: false,
    });
    expect(unticked?.validationErrors?.fieldErrors?.accepted).toEqual([
      ASSISTANT_CONSENT_CHECK,
    ]);
    const old = await grant({ version: "2020-01-01", accepted: true });
    expect(old?.serverError).toBe(ASSISTANT_CONSENT_OUTDATED);
    expect(await m.consent.getAssistantConsent("ana")).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("records the signed-in person's consent, without a refresh", async () => {
    const result = await grant({
      version: ASSISTANT_CONSENT_VERSION,
      accepted: true,
    });
    expect(result?.data).toEqual({ ok: true });
    // The client navigates after "Autorizado"; a refresh would cut it short.
    expect(refresh).not.toHaveBeenCalled();
    expect(await m.consent.getAssistantConsent("ana")).toMatchObject({
      version: ASSISTANT_CONSENT_VERSION,
      revokedAt: null,
    });
    expect(await m.consent.getAssistantConsent("bruno")).toBeNull();
  });

  it("refuses a locked session", async () => {
    signedIn.locked = true;
    const result = await grant({
      version: ASSISTANT_CONSENT_VERSION,
      accepted: true,
    });
    expect(result?.serverError).toBe(SESSION_LOCKED_MESSAGE);
  });
});

describe("revoking", () => {
  it("takes only the typed word", async () => {
    const result = await m.actions.revokeAssistantConsentAction({
      confirm: "apagr",
    });
    expect(result?.serverError).toBe(ASSISTANT_REVOKE_MISMATCH);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("works without the flag and erases only the signed-in person's records", async () => {
    signedIn.id = "bruno";
    await m.consent.grantAssistantConsent("bruno", ASSISTANT_CONSENT_VERSION);
    await m.db.insert(m.schema.moodEntries).values([
      { userId: "bruno", day: "2026-10-01", level: 3 },
      { userId: "ana", day: "2026-10-01", level: 4 },
    ]);
    const result = await m.actions.revokeAssistantConsentAction({
      confirm: " Apagar ",
    });
    expect(result?.data?.deleted.moodDays).toBe(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect((await m.consent.getAssistantConsent("bruno"))?.revokedAt).not.toBe(
      null,
    );
    expect((await m.consent.assistantDataCounts("ana")).moodDays).toBe(1);
  });

  it("refuses a locked session", async () => {
    signedIn.locked = true;
    const result = await m.actions.revokeAssistantConsentAction({
      confirm: "apagar",
    });
    expect(result?.serverError).toBe(SESSION_LOCKED_MESSAGE);
  });

  it("allows five tries in ten minutes", async () => {
    for (let i = 0; i < 5; i++) {
      const ok = await m.actions.revokeAssistantConsentAction({
        confirm: "apagar",
      });
      expect(ok?.serverError).toBeUndefined();
    }
    const sixth = await m.actions.revokeAssistantConsentAction({
      confirm: "apagar",
    });
    expect(sixth?.serverError).toBe(
      "Muitas tentativas. Espere alguns minutos e tente de novo.",
    );
  });
});

describe("getAssistantAccess", () => {
  it("is ready only with the flag and a current consent", async () => {
    expect(await m.gate.getAssistantAccess("ana")).toMatchObject({
      flag: true,
      consent: null,
      ready: false,
    });
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect((await m.gate.getAssistantAccess("ana")).ready).toBe(false);
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION);
    expect((await m.gate.getAssistantAccess("ana")).ready).toBe(true);
    // Bruno: a consent without the flag opens nothing.
    await m.consent.grantAssistantConsent("bruno", ASSISTANT_CONSENT_VERSION);
    expect(await m.gate.getAssistantAccess("bruno")).toMatchObject({
      flag: false,
      ready: false,
    });
  });
});

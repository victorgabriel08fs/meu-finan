// The gate of the Assistente's parts of the monthly recap against a real
// (in-memory) Postgres: only the flag with a current, unrevoked consent
// reads anything; every other case returns null and never throws.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT_CONSENT_VERSION } from "@/lib/legal/assistant-consent";

vi.mock("server-only", () => ({}));
process.env.DATABASE_URL = "pglite:memory";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  consent: typeof import("./domain/assistant-consent");
  recap: typeof import("./assistant-recap");
  closing: typeof import("./domain/month-closing");
  ana: import("./domain/context").UserContext;
};
let m: Modules;

// 14/nov/2026, 12:00 in São Paulo.
const NOW = Date.UTC(2026, 10, 14, 15, 0, 0);

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  await client.db
    .insert(schema.user)
    .values([{ id: "ana", name: "Ana", email: "ana@exemplo.com" }]);
  const context = await import("./domain/context");
  m = {
    db: client.db,
    schema,
    consent: await import("./domain/assistant-consent"),
    recap: await import("./assistant-recap"),
    closing: await import("./domain/month-closing"),
    ana: await context.getUserContext("ana", { now: NOW }),
  };
}, 120_000);

beforeEach(async () => {
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.assistantConsents);
});

const flagOn = () =>
  m.db
    .insert(m.schema.featureFlagOverrides)
    .values({ userId: "ana", key: "assistente_pessoal", enabled: true });
const range = () => m.closing.closingRange(m.ana, null).range;

describe("assistantRecapFor", () => {
  it("is null without the flag, even with a consent", async () => {
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION);
    expect(await m.recap.assistantRecapFor(m.ana, range())).toBeNull();
  });

  it("is null with the flag and no consent", async () => {
    await flagOn();
    expect(await m.recap.assistantRecapFor(m.ana, range())).toBeNull();
  });

  it("is null with a consent to an older text", async () => {
    await flagOn();
    await m.db.insert(m.schema.assistantConsents).values({
      userId: "ana",
      version: "2020-01-01",
      grantedAt: new Date("2020-01-01T12:00:00Z"),
    });
    expect(await m.recap.assistantRecapFor(m.ana, range())).toBeNull();
  });

  it("is null once the consent is revoked", async () => {
    await flagOn();
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION);
    await m.consent.revokeAssistantConsent("ana");
    expect(await m.recap.assistantRecapFor(m.ana, range())).toBeNull();
  });

  it("reads the month with the flag and a current consent", async () => {
    await flagOn();
    await m.consent.grantAssistantConsent("ana", ASSISTANT_CONSENT_VERSION);
    const result = await m.recap.assistantRecapFor(m.ana, range());
    expect(result).toMatchObject({
      start: "2026-10-01",
      end: "2026-10-31",
      month: "2026-10",
    });
  });
});

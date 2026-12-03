import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { MIN_TOKEN_LENGTH } from "@/proxy";
import {
  authOrigins,
  MIN_SECRET_LENGTH,
  readIdleLockCapSeconds,
  readServerEnvSafe,
} from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("readServerEnvSafe", () => {
  it("reports unset, ok and invalid without echoing the value", () => {
    expect(readServerEnvSafe("RECOVERY_TOKEN")).toEqual({ status: "unset" });
    vi.stubEnv("RECOVERY_TOKEN", "curto-segredo");
    const bad = readServerEnvSafe("RECOVERY_TOKEN");
    expect(bad.status).toBe("invalid");
    expect(JSON.stringify(bad)).not.toContain("curto-segredo");
    vi.stubEnv("RECOVERY_TOKEN", "x".repeat(32));
    expect(readServerEnvSafe("RECOVERY_TOKEN").status).toBe("ok");
  });

  it("reads PRIVACY_CONTACT_EMAIL as a lower-case e-mail", () => {
    expect(readServerEnvSafe("PRIVACY_CONTACT_EMAIL").status).toBe("unset");
    vi.stubEnv("PRIVACY_CONTACT_EMAIL", "Contato@Exemplo.com");
    expect(readServerEnvSafe("PRIVACY_CONTACT_EMAIL")).toEqual({
      status: "ok",
      value: "contato@exemplo.com",
    });
    vi.stubEnv("PRIVACY_CONTACT_EMAIL", "sem-arroba");
    const bad = readServerEnvSafe("PRIVACY_CONTACT_EMAIL");
    expect(bad.status).toBe("invalid");
    expect(JSON.stringify(bad)).not.toContain("sem-arroba");
  });

  it("checks the shape of the Google OAuth client without echoing it", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "123-abc.apps.googleusercontent.com");
    expect(readServerEnvSafe("GOOGLE_CLIENT_ID").status).toBe("ok");
    vi.stubEnv("GOOGLE_CLIENT_ID", "meu-cliente");
    const badId = readServerEnvSafe("GOOGLE_CLIENT_ID");
    expect(badId.status).toBe("invalid");
    expect(JSON.stringify(badId)).not.toContain("meu-cliente");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "curto-demais");
    const badSecret = readServerEnvSafe("GOOGLE_CLIENT_SECRET");
    expect(badSecret.status).toBe("invalid");
    expect(JSON.stringify(badSecret)).not.toContain("curto-demais");
  });

  it("accepts on or off for PASSWORD_LEAK_CHECK and refuses anything else", () => {
    vi.stubEnv("PASSWORD_LEAK_CHECK", "off");
    expect(readServerEnvSafe("PASSWORD_LEAK_CHECK")).toEqual({
      status: "ok",
      value: "off",
    });
    vi.stubEnv("PASSWORD_LEAK_CHECK", "on");
    expect(readServerEnvSafe("PASSWORD_LEAK_CHECK").status).toBe("ok");
    vi.stubEnv("PASSWORD_LEAK_CHECK", "talvez");
    const bad = readServerEnvSafe("PASSWORD_LEAK_CHECK");
    expect(bad.status).toBe("invalid");
    expect(JSON.stringify(bad)).not.toContain("talvez");
  });

  it("matches the proxy's minimum token length", () => {
    expect(MIN_TOKEN_LENGTH).toBe(MIN_SECRET_LENGTH);
  });
});

describe("IDLE_LOCK_SECONDS", () => {
  it("accepts 10 to 3600 seconds and ignores anything else", () => {
    vi.stubEnv("IDLE_LOCK_SECONDS", "");
    expect(readIdleLockCapSeconds()).toBeNull();
    vi.stubEnv("IDLE_LOCK_SECONDS", "20");
    expect(readIdleLockCapSeconds()).toBe(20);
    vi.stubEnv("IDLE_LOCK_SECONDS", "3600");
    expect(readIdleLockCapSeconds()).toBe(3600);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const bad of ["9", "3601", "1.5", "abc", "-20"]) {
      vi.stubEnv("IDLE_LOCK_SECONDS", bad);
      expect(readIdleLockCapSeconds()).toBeNull();
    }
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("authOrigins", () => {
  it("uses the Vercel host only in production", () => {
    vi.stubEnv("BETTER_AUTH_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "meu.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(authOrigins().origin).toBe("http://localhost:3000");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(authOrigins().origin).toBe("https://meu.vercel.app");
  });

  it("ignores an invalid PASSKEY_RP_ID instead of throwing", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://exemplo.com");
    vi.stubEnv("PASSKEY_RP_ID", "https://exemplo.com/x");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(authOrigins().rpId).toBe("exemplo.com");
  });
});

describe("SENTRY_DSN", () => {
  it("accepts a DSN and rejects garbage without echoing it", () => {
    vi.stubEnv("SENTRY_DSN", "https://abc@o1.ingest.us.sentry.io/1");
    expect(readServerEnvSafe("SENTRY_DSN").status).toBe("ok");
    vi.stubEnv("SENTRY_DSN", "isto-nao-e-dsn");
    const bad = readServerEnvSafe("SENTRY_DSN");
    expect(bad.status).toBe("invalid");
    expect(JSON.stringify(bad)).not.toContain("isto-nao-e-dsn");
  });
});

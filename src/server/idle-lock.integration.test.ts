// The idle lock (doc 01 §11.3) against the real Better Auth configuration
// and the real Data Access Layer on PGlite: sessions are born active, use is
// written at most every 30 s (also with the flag off), an idle session with
// the flag on is sent to /desbloquear from pages, refused by every kind of
// Server Action and by Better Auth outside the short allowlist, and unlocking
// with the password opens a new session and ends the locked one. One
// person's lock never touches another session.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGAL_VERSION } from "@/lib/legal/version";
import { SESSION_LOCKED_MESSAGE } from "@/lib/security/idle-lock";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
// Outside a Next.js request there is no cookie store to write to.
vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ id: "next-cookies" }),
}));
// The request the Data Access Layer reads: whoever is calling, and the path
// src/proxy.ts would have handed the page.
const request = vi.hoisted(() => ({ cookie: "", path: "/extrato" }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: request.cookie, "x-meu-finan-path": request.path }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));

process.env.DATABASE_URL = "pglite:memory";
process.env.BETTER_AUTH_SECRET = "test-secret-0123456789abcdef0123456789";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.OWNER_EMAIL = "ana@exemplo.com";

const PASSWORD = "uma senha bem longa";
const ORIGIN = "http://localhost:3000";
const MINUTE = 60_000;

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  auth: typeof import("./auth")["auth"];
  dal: typeof import("./dal");
  activity: typeof import("./domain/session-activity");
  preferences: typeof import("./actions/preferences");
  lock: typeof import("./actions/session-lock");
  admin: typeof import("./actions/admin");
  legal: typeof import("./actions/legal");
};
let m: Modules;

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  const authModule = await import("./auth");
  const context = await authModule.auth.$context;
  for (const [id, role] of [
    ["ana", "admin"],
    ["bruno", "user"],
  ] as const) {
    await client.db.insert(schema.user).values({
      id,
      name: id,
      email: `${id}@exemplo.com`,
      role,
      emailVerified: true,
      legalVersion: LEGAL_VERSION,
    });
    await client.db.insert(schema.account).values({
      id: `account-${id}`,
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await context.password.hash(PASSWORD),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  m = {
    db: client.db,
    schema,
    auth: authModule.auth,
    dal: await import("./dal"),
    activity: await import("./domain/session-activity"),
    preferences: await import("./actions/preferences"),
    lock: await import("./actions/session-lock"),
    admin: await import("./actions/admin"),
    legal: await import("./actions/legal"),
  };
}, 120_000);

beforeEach(async () => {
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.rateLimit);
  request.path = "/extrato";
});

const cookieOf = (response: Response) =>
  (response.headers.get("set-cookie") ?? "")
    .split(",")
    .map((part) => part.split(";")[0]?.trim())
    .filter((part) => part?.includes("session_token"))
    .join("; ");

async function signInResponse(
  id: "ana" | "bruno",
  password = PASSWORD,
  cookie = "",
): Promise<Response> {
  return m.auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ email: `${id}@exemplo.com`, password }),
    }),
  );
}

async function signIn(id: "ana" | "bruno"): Promise<string> {
  const response = await signInResponse(id);
  expect(response.status).toBe(200);
  return cookieOf(response);
}

/** The session row behind a cookie (as the server reads it). */
async function sessionOf(cookie: string) {
  const found = await m.auth.api.getSession({
    headers: new Headers({ cookie }),
  });
  if (!found) throw new Error("sem sessão");
  const [row] = await m.db
    .select()
    .from(m.schema.session)
    .where(eq(m.schema.session.id, found.session.id));
  if (!row) throw new Error("sem linha");
  return row;
}

async function idleFor(cookie: string, ms: number) {
  const row = await sessionOf(cookie);
  const at = new Date(Date.now() - ms);
  await m.db
    .update(m.schema.session)
    .set({ lastActiveAt: at, createdAt: at })
    .where(eq(m.schema.session.id, row.id));
  return row.id;
}

async function flagOn(userId: string) {
  await m.db
    .insert(m.schema.featureFlagOverrides)
    .values({ userId, key: "bloqueio_inatividade", enabled: true });
}

async function themeOf(userId: string) {
  const [row] = await m.db
    .select({ theme: m.schema.userSettings.theme })
    .from(m.schema.userSettings)
    .where(eq(m.schema.userSettings.userId, userId));
  return row?.theme ?? null;
}

const as = (cookie: string) => {
  request.cookie = cookie;
};

describe("activity", () => {
  it("is set when the session is created", async () => {
    const row = await sessionOf(await signIn("ana"));
    expect(row.lastActiveAt).toBeInstanceOf(Date);
  });

  it("is written at most every 30 s, even with the flag off, and never locks then", async () => {
    const cookie = await signIn("bruno");
    as(cookie);
    const id = await idleFor(cookie, 20 * MINUTE);
    await expect(m.dal.requireUser()).resolves.toMatchObject({ id: "bruno" });
    const [touched] = await m.db
      .select({ at: m.schema.session.lastActiveAt })
      .from(m.schema.session)
      .where(eq(m.schema.session.id, id));
    expect(Date.now() - (touched?.at?.getTime() ?? 0)).toBeLessThan(5_000);
    // Within 30 s nothing is written again.
    expect(
      await m.activity.touchSessionActivity({
        sessionId: id,
        userId: "bruno",
        now: new Date(),
        minutes: null,
      }),
    ).toBeNull();
  });

  it("never brings back a locked session, nor another person's", async () => {
    const cookie = await signIn("bruno");
    const id = await idleFor(cookie, 20 * MINUTE);
    const touch = (userId: string, minutes: number | null) =>
      m.activity.touchSessionActivity({
        sessionId: id,
        userId,
        now: new Date(),
        minutes,
      });
    expect(await touch("bruno", 15)).toBeNull();
    expect(await touch("bruno", 15)).toBeNull();
    expect(await touch("ana", null)).toBeNull();
    const row = await sessionOf(cookie);
    expect(Date.now() - (row.lastActiveAt?.getTime() ?? 0)).toBeGreaterThan(
      19 * MINUTE,
    );
  });
});

describe("a locked session", () => {
  let locked = "";
  let other = "";

  beforeEach(async () => {
    await flagOn("ana");
    locked = await signIn("ana");
    other = await signIn("ana");
    await idleFor(locked, 16 * MINUTE);
  });

  it("goes to /desbloquear from pages, and back to a safe path only", async () => {
    as(locked);
    await expect(m.dal.requireUser()).rejects.toThrow(
      "redirect:/desbloquear?voltar=%2Fextrato",
    );
    for (const forged of ["//evil.com", "https://evil.com", "/desbloquear"]) {
      request.path = forged;
      await expect(m.dal.requireSignedIn()).rejects.toThrow(
        "redirect:/desbloquear?voltar=%2Finicio",
      );
    }
    expect(await m.dal.getSession()).toBeNull();
    expect(await m.dal.getRecentSignIn()).toBeNull();
    expect(await m.dal.getAdminAccess()).toBeNull();
    expect(await m.dal.getUnlockState()).toMatchObject({
      status: "locked",
      user: { id: "ana" },
      hasPasskey: false,
    });
  });

  it("is refused by every kind of action, and nothing is written", async () => {
    as(locked);
    const before = await themeOf("ana");
    const theme = await m.preferences.setThemeAction({ theme: "light" });
    expect(theme?.serverError).toBe(SESSION_LOCKED_MESSAGE);
    expect(await themeOf("ana")).toBe(before);
    const flagged = await m.lock.setIdleLockMinutesAction({ minutes: 5 });
    expect(flagged?.serverError).toBe(SESSION_LOCKED_MESSAGE);
    const admin = await m.admin.setUserRoleAction({
      userId: "bruno",
      role: "admin",
    });
    expect(admin?.serverError).toBe(SESSION_LOCKED_MESSAGE);
    const legal = await m.legal.acceptLegalAction({
      version: LEGAL_VERSION,
      accepted: true,
    });
    expect(legal?.serverError).toBe(SESSION_LOCKED_MESSAGE);
  });

  it("gets a pulse that says so, without being brought back", async () => {
    as(locked);
    expect((await m.lock.sessionPulseAction())?.data).toEqual({
      status: "locked",
    });
    as(other);
    const pulse = (await m.lock.sessionPulseAction())?.data;
    expect(pulse?.status).toBe("active");
    as("");
    expect((await m.lock.sessionPulseAction())?.data).toEqual({
      status: "signed-out",
    });
    as(locked);
    expect((await m.dal.getSessionState()).status).toBe("locked");
  });

  it("reaches only signing in and out in Better Auth", async () => {
    const call = (path: string, method = "GET", body?: unknown) =>
      m.auth.handler(
        new Request(`${ORIGIN}/api/auth${path}`, {
          method,
          headers: {
            origin: ORIGIN,
            cookie: locked,
            "content-type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
    for (const [path, method, body] of [
      ["/list-sessions", "GET"],
      ["/passkey/list-user-passkeys", "GET"],
      ["/list-accounts", "GET"],
      ["/passkey/generate-register-options", "GET"],
      ["/revoke-other-sessions", "POST", {}],
      ["/revoke-sessions", "POST", {}],
      ["/update-user", "POST", { name: "Outra" }],
      [
        "/change-password",
        "POST",
        { currentPassword: PASSWORD, newPassword: "outra senha bem longa" },
      ],
      ["/link-social", "POST", { provider: "google" }],
    ] as const) {
      const response = await call(path, method, body);
      expect(response.status, path).toBe(403);
      expect((await response.json()).code, path).toBe("SESSION_LOCKED");
    }
    expect((await call("/get-session")).status).toBe(200);
  });

  it("unlocks with the password: a new session, and the locked one ends", async () => {
    const lockedId = (await sessionOf(locked)).id;
    const wrong = await signInResponse("ana", "senha errada demais", locked);
    expect(wrong.status).toBe(401);
    const response = await signInResponse("ana", PASSWORD, locked);
    expect(response.status).toBe(200);
    const fresh = cookieOf(response);
    const gone = await m.db
      .select({ id: m.schema.session.id })
      .from(m.schema.session)
      .where(eq(m.schema.session.id, lockedId));
    expect(gone).toEqual([]);
    as(fresh);
    await expect(m.dal.requireUser()).resolves.toMatchObject({ id: "ana" });
    // Ana's other session was never locked.
    as(other);
    expect((await m.dal.getSessionState()).status).toBe("active");
  });

  it("leaves Bruno alone, and Bruno's flag off never locks him", async () => {
    const bruno = await signIn("bruno");
    await idleFor(bruno, 16 * MINUTE);
    as(bruno);
    await expect(m.dal.requireUser()).resolves.toMatchObject({ id: "bruno" });
  });
});

describe("passkey sign-in", () => {
  it("needs user verification (Face ID, digital or PIN)", async () => {
    const authenticatorData = (flags: number) => {
      const bytes = Buffer.alloc(37);
      bytes[32] = flags;
      return bytes.toString("base64url");
    };
    const response = await m.auth.handler(
      new Request(`${ORIGIN}/api/auth/passkey/verify-authentication`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({
          response: {
            id: "cred",
            rawId: "cred",
            type: "public-key",
            clientExtensionResults: {},
            response: {
              clientDataJSON: "e30",
              authenticatorData: authenticatorData(0x01),
              signature: "c2ln",
            },
          },
        }),
      }),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe(
      "PASSKEY_USER_VERIFICATION_REQUIRED",
    );
  });
});

describe("Bloqueio automático", () => {
  it("follows the person's time and the flag", async () => {
    const cookie = await signIn("bruno");
    as(cookie);
    const off = await m.lock.setIdleLockMinutesAction({ minutes: 5 });
    expect(off?.serverError).toBe("O bloqueio automático não está disponível.");
    await flagOn("bruno");
    const bad = await m.lock.setIdleLockMinutesAction({ minutes: 7 as never });
    expect(bad?.validationErrors).toBeDefined();
    expect(
      (await m.lock.setIdleLockMinutesAction({ minutes: 5 }))?.serverError,
    ).toBeUndefined();
    const [row] = await m.db
      .select({ minutes: m.schema.userSettings.idleLockMinutes })
      .from(m.schema.userSettings)
      .where(eq(m.schema.userSettings.userId, "bruno"));
    expect(row?.minutes).toBe(5);
    await expect(
      m.db
        .insert(m.schema.userSettings)
        .values({ userId: "ana", idleLockMinutes: 7 }),
    ).rejects.toThrow();
    // Six minutes idle: locked with 5, not with Ana's default 15.
    await idleFor(cookie, 6 * MINUTE);
    expect((await m.dal.getSessionState()).status).toBe("locked");
  });
});

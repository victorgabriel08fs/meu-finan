// The unlock PIN (doc 01 §11.3) against the real Better Auth configuration,
// the real Data Access Layer and the actions on PGlite: the PIN keeps the
// same session (only its activity moves; freshness and the passkey
// confirmation do not come back), five wrong PINs in a row block it until a
// real sign-in or a new PIN, attempts are reserved atomically, and nothing
// crosses from one person to another.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGAL_VERSION } from "@/lib/legal/version";
import { PIN_WEAK_MESSAGE } from "@/lib/security/pin";
import { RECENT_SIGN_IN_REQUIRED } from "@/lib/security/recent-sign-in";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ id: "next-cookies" }),
}));
const request = vi.hoisted(() => ({ cookie: "" }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: request.cookie, "x-meu-finan-path": "/extrato" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));

const SECRET = "test-secret-0123456789abcdef0123456789";
process.env.DATABASE_URL = "pglite:memory";
process.env.BETTER_AUTH_SECRET = SECRET;
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.OWNER_EMAIL = "ana@exemplo.com";

const PASSWORD = "uma senha bem longa";
const ORIGIN = "http://localhost:3000";
const MINUTE = 60_000;
const PIN = "731946";
const WRONG = "280461";

type Modules = {
  db: typeof import("./db/client")["db"];
  schema: typeof import("./db/schema");
  auth: typeof import("./auth")["auth"];
  dal: typeof import("./dal");
  lock: typeof import("./actions/session-lock");
  pin: typeof import("./domain/session-pin");
  hash: typeof import("./security/pin-hash");
};
let m: Modules;

beforeAll(async () => {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = await import("./db/client");
  await migrate(client.db as never, { migrationsFolder: "drizzle" });
  const schema = await import("./db/schema");
  const authModule = await import("./auth");
  const context = await authModule.auth.$context;
  for (const id of ["ana", "lia"]) {
    await client.db.insert(schema.user).values({
      id,
      name: id,
      email: `${id}@exemplo.com`,
      role: id === "ana" ? "admin" : "user",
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
    lock: await import("./actions/session-lock"),
    pin: await import("./domain/session-pin"),
    hash: await import("./security/pin-hash"),
  };
}, 120_000);

beforeEach(async () => {
  await m.db.delete(m.schema.featureFlagOverrides);
  await m.db.delete(m.schema.rateLimit);
  await m.db.delete(m.schema.userPin);
  await m.db.delete(m.schema.session);
  await m.db.insert(m.schema.featureFlagOverrides).values([
    { userId: "ana", key: "bloqueio_inatividade", enabled: true },
    { userId: "lia", key: "bloqueio_inatividade", enabled: true },
  ]);
});

const cookieOf = (response: Response) =>
  (response.headers.get("set-cookie") ?? "")
    .split(",")
    .map((part) => part.split(";")[0]?.trim())
    .filter((part) => part?.includes("session_token"))
    .join("; ");

async function signIn(id: string): Promise<string> {
  const response = await m.auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ email: `${id}@exemplo.com`, password: PASSWORD }),
    }),
  );
  expect(response.status).toBe(200);
  return cookieOf(response);
}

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

/** Idle (and created) `ms` ago. */
async function idleFor(cookie: string, ms: number, created = ms) {
  const row = await sessionOf(cookie);
  await m.db
    .update(m.schema.session)
    .set({
      lastActiveAt: new Date(Date.now() - ms),
      createdAt: new Date(Date.now() - created),
    })
    .where(eq(m.schema.session.id, row.id));
  return row;
}

async function storePin(userId: string, pin = PIN, secret = SECRET) {
  await m.db.insert(m.schema.userPin).values({
    userId,
    pinHash: await m.hash.hashPin(userId, pin, secret),
  });
}

async function attemptsOf(userId: string) {
  const [row] = await m.db
    .select({ failed: m.schema.userPin.failedAttempts })
    .from(m.schema.userPin)
    .where(eq(m.schema.userPin.userId, userId));
  return row?.failed;
}

const as = (cookie: string) => {
  request.cookie = cookie;
};
const unlock = async (pin: string) =>
  (await m.lock.unlockWithPinAction({ pin }))?.data;

describe("unlocking with the PIN", () => {
  it("keeps the same session: only the activity moves", async () => {
    await storePin("ana");
    const cookie = await signIn("ana");
    const { id } = await idleFor(cookie, 20 * MINUTE, 2 * 24 * 60 * MINUTE);
    await m.db
      .update(m.schema.session)
      .set({ passkeyVerifiedAt: new Date() })
      .where(eq(m.schema.session.id, id));
    const before = await sessionOf(cookie);
    as(cookie);
    expect((await m.dal.getSessionState()).status).toBe("locked");
    expect(await m.dal.getUnlockState()).toMatchObject({
      status: "locked",
      pin: { status: "ready", attemptsLeft: 5 },
    });
    const count = (await m.db.select().from(m.schema.session)).length;

    const result = await unlock(PIN);
    expect(result).toMatchObject({ status: "unlocked" });

    const after = await sessionOf(cookie);
    expect(after.id).toBe(before.id);
    expect(after.token).toBe(before.token);
    expect(after.createdAt.getTime()).toBe(before.createdAt.getTime());
    expect(after.passkeyVerifiedAt).toBeNull();
    expect(Date.now() - (after.lastActiveAt?.getTime() ?? 0)).toBeLessThan(
      5_000,
    );
    expect((await m.db.select().from(m.schema.session)).length).toBe(count);
    expect((await m.dal.getSessionState()).status).toBe("active");
    // Freshness does not come back.
    expect((await m.dal.getRecentSignIn())?.recent).toBe(false);
    // Better Auth lets the session through again.
    const listed = await m.auth.handler(
      new Request(`${ORIGIN}/api/auth/passkey/list-user-passkeys`, {
        headers: { origin: ORIGIN, cookie },
      }),
    );
    expect(listed.status).toBe(200);
  });

  it("answers an active session without spending an attempt, and signed out", async () => {
    await storePin("ana");
    as(await signIn("ana"));
    expect(await unlock(WRONG)).toEqual({ status: "active" });
    expect(await attemptsOf("ana")).toBe(0);
    as("");
    expect(await unlock(PIN)).toEqual({ status: "signed-out" });
  });

  it("blocks after five wrong PINs, keeps the session, and a sign-in clears it", async () => {
    await storePin("lia");
    const cookie = await signIn("lia");
    await idleFor(cookie, 20 * MINUTE);
    as(cookie);
    const left: number[] = [];
    for (let i = 0; i < 4; i++) {
      const result = await unlock(WRONG);
      if (result?.status === "wrong") left.push(result.attemptsLeft);
    }
    expect(left).toEqual([4, 3, 2, 1]);
    expect(await unlock(WRONG)).toEqual({ status: "blocked" });
    expect(await unlock(PIN)).toEqual({ status: "blocked" });
    expect(await attemptsOf("lia")).toBe(5);
    expect(await m.pin.getPinStatus("lia")).toEqual({ status: "blocked" });
    expect((await m.dal.getSessionState()).status).toBe("locked");
    // Ana's sign-in does not touch Lia's count; Lia's does.
    await signIn("ana");
    expect(await attemptsOf("lia")).toBe(5);
    await signIn("lia");
    expect(await attemptsOf("lia")).toBe(0);
  });

  it("reserves attempts atomically under parallel requests", async () => {
    await storePin("lia");
    const cookie = await signIn("lia");
    await idleFor(cookie, 20 * MINUTE);
    as(cookie);
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        m.pin.unlockWithPin({
          userId: "lia",
          sessionId: "unused",
          pin: WRONG,
          now: new Date(),
        }),
      ),
    );
    expect(await attemptsOf("lia")).toBe(5);
    const wrong = results.filter((r) => r.status === "wrong").length;
    const lastAllowed = results.filter(
      (r) => r.status === "blocked" && r.now,
    ).length;
    expect(wrong + lastAllowed).toBe(5);
  });

  it("never crosses people", async () => {
    await storePin("ana", "582903");
    await storePin("lia");
    const cookie = await signIn("lia");
    await idleFor(cookie, 20 * MINUTE);
    as(cookie);
    expect(await unlock("582903")).toMatchObject({ status: "wrong" });
    expect(await attemptsOf("ana")).toBe(0);
    expect(await attemptsOf("lia")).toBe(1);
  });

  it("treats a PIN from another secret as no PIN, without an attempt", async () => {
    await storePin("lia", PIN, "another-secret-0123456789abcdef012345");
    const cookie = await signIn("lia");
    await idleFor(cookie, 20 * MINUTE);
    as(cookie);
    expect(await m.pin.getPinStatus("lia")).toEqual({ status: "none" });
    expect(await unlock(PIN)).toEqual({ status: "no-pin" });
    expect(await attemptsOf("lia")).toBe(0);
  });

  it("is throttled", async () => {
    await storePin("lia");
    const cookie = await signIn("lia");
    await idleFor(cookie, 20 * MINUTE);
    as(cookie);
    for (let i = 0; i < 10; i++) await unlock(WRONG);
    expect(await unlock(PIN)).toMatchObject({ status: "throttled" });
  });

  it("never locks with Nunca", async () => {
    await m.db
      .insert(m.schema.userSettings)
      .values({ userId: "lia", idleLockMinutes: 0 })
      .onConflictDoUpdate({
        target: m.schema.userSettings.userId,
        set: { idleLockMinutes: 0 },
      });
    const cookie = await signIn("lia");
    await idleFor(cookie, 10 * 60 * MINUTE);
    as(cookie);
    expect((await m.dal.getSessionState()).status).toBe("active");
    await m.db
      .update(m.schema.userSettings)
      .set({ idleLockMinutes: 15 })
      .where(eq(m.schema.userSettings.userId, "lia"));
  });
});

describe("setting the PIN", () => {
  it("refuses weak PINs and needs a fresh session without the current one", async () => {
    const cookie = await signIn("lia");
    as(cookie);
    expect((await m.lock.setPinAction({ pin: "123456" }))?.serverError).toBe(
      PIN_WEAK_MESSAGE,
    );
    await idleFor(cookie, 0, 25 * 60 * MINUTE);
    expect((await m.lock.setPinAction({ pin: PIN }))?.serverError).toBe(
      RECENT_SIGN_IN_REQUIRED,
    );
    expect(await m.pin.getPinStatus("lia")).toEqual({ status: "none" });
  });

  it("creates from a fresh session and changes with the current PIN in an old one", async () => {
    const cookie = await signIn("lia");
    as(cookie);
    expect((await m.lock.setPinAction({ pin: PIN }))?.data).toEqual({
      status: "saved",
      mode: "create",
    });
    const [row] = await m.db.select().from(m.schema.userPin);
    expect(row?.pinHash.startsWith("v1$")).toBe(true);
    expect(row?.pinHash).not.toContain(PIN);
    await idleFor(cookie, 0, 25 * 60 * MINUTE);
    expect(
      (await m.lock.setPinAction({ pin: "640275", currentPin: WRONG }))?.data,
    ).toEqual({ status: "wrong-current", attemptsLeft: 4 });
    expect(
      (await m.lock.setPinAction({ pin: "640275", currentPin: PIN }))?.data,
    ).toEqual({ status: "saved", mode: "change" });
    expect(await m.pin.getPinStatus("lia")).toEqual({
      status: "ready",
      attemptsLeft: 5,
    });
  });

  it("verifies the current PIN: wrong spends an attempt, right keeps the count and the block", async () => {
    await storePin("lia");
    const cookie = await signIn("lia");
    as(cookie);
    const verify = async (pin: string) =>
      (await m.lock.verifyCurrentPinAction({ pin }))?.data;
    expect(await verify(WRONG)).toEqual({ status: "wrong", attemptsLeft: 4 });
    expect(await verify(PIN)).toEqual({ status: "ok" });
    expect(await attemptsOf("lia")).toBe(1);
    // Nothing else moves: the session keeps its activity.
    const before = (await sessionOf(cookie))?.lastActiveAt;
    expect(await verify(PIN)).toEqual({ status: "ok" });
    expect((await sessionOf(cookie))?.lastActiveAt).toEqual(before);
    for (let i = 0; i < 3; i++) await verify(WRONG);
    expect(await verify(WRONG)).toEqual({ status: "blocked" });
    expect(await verify(PIN)).toEqual({ status: "blocked" });
    expect(await attemptsOf("lia")).toBe(5);
  });

  it("refuses verification with the flag off", async () => {
    await storePin("lia");
    await m.db.delete(m.schema.featureFlagOverrides);
    as(await signIn("lia"));
    expect(
      (await m.lock.verifyCurrentPinAction({ pin: PIN }))?.serverError,
    ).toBe("O bloqueio automático não está disponível.");
  });

  it("is refused with the flag off; removing needs no flag", async () => {
    await storePin("lia");
    await m.db.delete(m.schema.featureFlagOverrides);
    as(await signIn("lia"));
    expect((await m.lock.setPinAction({ pin: "640275" }))?.serverError).toBe(
      "O bloqueio automático não está disponível.",
    );
    expect((await m.lock.removePinAction())?.serverError).toBeUndefined();
    expect(await m.pin.getPinStatus("lia")).toEqual({ status: "none" });
  });
});

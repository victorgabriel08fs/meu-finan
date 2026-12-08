// The PIN that unlocks the idle lock (doc 01 §11.3): status, saving,
// removing and unlocking with it. One per account, in user_pin, hashed by
// src/server/security/pin-hash.ts with a pepper derived from
// BETTER_AUTH_SECRET. Every attempt (unlocking, or changing it with the
// current one) is reserved atomically before scrypt runs, so at most
// MAX_PIN_ATTEMPTS checks happen per cycle even with parallel requests, and
// no lock is held during the hash. The PIN gives back "use" of the same
// session, never "freshness": session.created_at does not change.
import { and, eq, sql } from "drizzle-orm";
import {
  isPinFormat,
  MAX_PIN_ATTEMPTS,
  PIN_FORMAT_MESSAGE,
  PIN_WEAK_MESSAGE,
  type PinStatus,
  pinWeakness,
} from "@/lib/security/pin";
import { isFreshSession } from "@/lib/security/recent-sign-in";
import { db, type Executor } from "@/server/db/client";
import { session, userPin } from "@/server/db/schema";
import { requireServerEnv } from "@/server/env";
import {
  hashPin,
  isCurrentPinHash,
  verifyPin,
} from "@/server/security/pin-hash";
import { DomainError } from "./errors";

/** Read only at runtime (never while building). */
const pinSecret = () => requireServerEnv("BETTER_AUTH_SECRET");

/** The person's PIN as the screens see it; a stale hash counts as none. */
export async function getPinStatus(
  userId: string,
  executor: Executor = db,
): Promise<PinStatus> {
  const [row] = await executor
    .select({
      pinHash: userPin.pinHash,
      failedAttempts: userPin.failedAttempts,
    })
    .from(userPin)
    .where(eq(userPin.userId, userId))
    .limit(1);
  if (!row || !isCurrentPinHash(row.pinHash, pinSecret())) {
    return { status: "none" };
  }
  if (row.failedAttempts >= MAX_PIN_ATTEMPTS) return { status: "blocked" };
  return {
    status: "ready",
    attemptsLeft: MAX_PIN_ATTEMPTS - row.failedAttempts,
  };
}

type Attempt =
  | { status: "match"; pinHash: string }
  | { status: "wrong"; attemptsLeft: number }
  /** `now`: this attempt was the last one allowed. */
  | { status: "blocked"; now: boolean }
  | { status: "no-pin" };

/**
 * Spends one attempt and checks `pin`. The reservation is a single
 * conditional UPDATE; a stale hash gives the attempt back and counts as no
 * PIN.
 */
async function reserveAndVerify(userId: string, pin: string): Promise<Attempt> {
  const secret = pinSecret();
  const [reserved] = await db
    .update(userPin)
    .set({
      failedAttempts: sql`${userPin.failedAttempts} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(userPin.userId, userId),
        sql`${userPin.failedAttempts} < ${MAX_PIN_ATTEMPTS}`,
      ),
    )
    .returning({
      pinHash: userPin.pinHash,
      failedAttempts: userPin.failedAttempts,
    });
  if (!reserved) {
    const [row] = await db
      .select({ pinHash: userPin.pinHash })
      .from(userPin)
      .where(eq(userPin.userId, userId))
      .limit(1);
    return row && isCurrentPinHash(row.pinHash, secret)
      ? { status: "blocked", now: false }
      : { status: "no-pin" };
  }
  const result = await verifyPin(userId, pin, reserved.pinHash, secret);
  if (result === "match") {
    return { status: "match", pinHash: reserved.pinHash };
  }
  if (result === "stale") {
    await db
      .update(userPin)
      .set({ failedAttempts: sql`greatest(${userPin.failedAttempts} - 1, 0)` })
      .where(
        and(eq(userPin.userId, userId), eq(userPin.pinHash, reserved.pinHash)),
      );
    return { status: "no-pin" };
  }
  const attemptsLeft = MAX_PIN_ATTEMPTS - reserved.failedAttempts;
  return attemptsLeft <= 0
    ? { status: "blocked", now: true }
    : { status: "wrong", attemptsLeft };
}

/** Clears the wrong attempts (a real sign-in, a new PIN). */
export async function resetPinAttempts(
  userId: string,
  executor: Executor = db,
): Promise<void> {
  await executor
    .update(userPin)
    .set({ failedAttempts: 0 })
    .where(and(eq(userPin.userId, userId), sql`${userPin.failedAttempts} > 0`));
}

export type PinUnlockOutcome =
  | { status: "unlocked" }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "blocked"; now: boolean }
  | { status: "no-pin" }
  | { status: "signed-out" };

/**
 * Unlocks the session `sessionId` of `userId` with the PIN: the same session
 * goes on (only last_active_at is written), its passkey confirmation of
 * Administração is dropped, and the wrong attempts are cleared. The caller
 * checked that the session is locked; both ids come from the cookie.
 */
export async function unlockWithPin(input: {
  userId: string;
  sessionId: string;
  pin: string;
  now: Date;
}): Promise<PinUnlockOutcome> {
  const { userId, sessionId, pin, now } = input;
  const attempt = await reserveAndVerify(userId, pin);
  if (attempt.status !== "match") return attempt;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(session)
      .set({
        lastActiveAt: now,
        passkeyVerifiedAt: null,
        updatedAt: sql`${session.updatedAt}`,
      })
      .where(and(eq(session.id, sessionId), eq(session.userId, userId)))
      .returning({ id: session.id });
    if (!row) return { status: "signed-out" } as const;
    // Only the PIN that was checked: a PIN changed meanwhile keeps its count.
    await tx
      .update(userPin)
      .set({ failedAttempts: 0 })
      .where(
        and(eq(userPin.userId, userId), eq(userPin.pinHash, attempt.pinHash)),
      );
    return { status: "unlocked" } as const;
  });
}

export type PinCheckOutcome =
  | { status: "ok" }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "blocked"; now: boolean }
  | { status: "no-pin" };

/**
 * Checks the current PIN without changing anything else (the first step of
 * "Trocar PIN"). A wrong one spends an attempt like the unlock; a right one
 * gives its attempt back, so the count stays as it was and a block is never
 * lifted nor caused by it. Nothing else is written; savePin checks again.
 */
export async function checkCurrentPin(
  userId: string,
  pin: string,
): Promise<PinCheckOutcome> {
  const attempt = await reserveAndVerify(userId, pin);
  if (attempt.status !== "match") return attempt;
  await db
    .update(userPin)
    .set({ failedAttempts: sql`greatest(${userPin.failedAttempts} - 1, 0)` })
    .where(
      and(eq(userPin.userId, userId), eq(userPin.pinHash, attempt.pinHash)),
    );
  return { status: "ok" };
}

export type SavePinOutcome =
  | { status: "saved"; mode: "create" | "change" | "reset" }
  | { status: "wrong-current"; attemptsLeft: number }
  /** `now`: this attempt was the last one allowed. */
  | { status: "blocked"; now: boolean }
  | { status: "reauth" };

/**
 * Creates, changes or resets the PIN. With the current PIN (spending an
 * attempt like the unlock), at any time; without it (first PIN, forgotten,
 * blocked or stale), only from a session created within FRESH_SESSION_HOURS,
 * so whoever finds the app open cannot plant a PIN they know. The hash is
 * computed before anything is written.
 */
export async function savePin(input: {
  userId: string;
  pin: string;
  sessionCreatedAt: Date;
  currentPin?: string;
  now: Date;
}): Promise<SavePinOutcome> {
  const { userId, pin, currentPin, sessionCreatedAt, now } = input;
  if (!isPinFormat(pin)) throw new DomainError(PIN_FORMAT_MESSAGE);
  if (pinWeakness(pin)) throw new DomainError(PIN_WEAK_MESSAGE);
  const status = await getPinStatus(userId);
  let mode: "create" | "change" | "reset" =
    status.status === "none" ? "create" : "reset";
  let verified = false;
  if (currentPin !== undefined && status.status === "ready") {
    const attempt = await reserveAndVerify(userId, currentPin);
    if (attempt.status === "wrong") {
      return { status: "wrong-current", attemptsLeft: attempt.attemptsLeft };
    }
    if (attempt.status === "blocked") return attempt;
    if (attempt.status === "match") {
      verified = true;
      mode = "change";
    } else {
      mode = "create";
    }
  }
  if (!verified && !isFreshSession(sessionCreatedAt, now)) {
    return { status: "reauth" };
  }
  const pinHash = await hashPin(userId, pin, pinSecret());
  await db
    .insert(userPin)
    .values({ userId, pinHash, failedAttempts: 0 })
    .onConflictDoUpdate({
      target: userPin.userId,
      set: { pinHash, failedAttempts: 0, updatedAt: now },
    });
  return { status: "saved", mode };
}

/** Removes the PIN: the unlock asks for the passkey or the password again. */
export async function removePin(userId: string): Promise<void> {
  await db.delete(userPin).where(eq(userPin.userId, userId));
}

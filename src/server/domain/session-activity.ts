// Activity of a session and the idle lock's policy (doc 01 §11.3). The pure
// rules live in src/lib/security/idle-lock.ts; the DAL decides with them.
// Does not import the DAL: the DAL and Better Auth's hook both call it.
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import {
  effectiveIdleMinutes,
  type IdleLockChoice,
  toIdleLockChoice,
  touchIntervalMs,
} from "@/lib/security/idle-lock";
import { db, type Executor } from "@/server/db/client";
import { session, userSettings } from "@/server/db/schema";
import { readIdleLockCapSeconds } from "@/server/env";
import { getFlags, loadFlags } from "@/server/flags";
import { settingsRowOf } from "./preferences";

/**
 * `enabled`: the flag bloqueio_inatividade is on for this person and they did
 * not choose "Nunca". `minutes`: the time that applies, in (possibly
 * fractional) minutes; null for "Nunca".
 */
export type IdleLockPolicy =
  | { enabled: true; minutes: number }
  | { enabled: false; minutes: number | null };

/**
 * Whether the person's sessions lock when idle, and after how long. Without
 * an executor, from the request's flags and settings row (rendering); with
 * one, straight from the database (Better Auth's hook, tests).
 */
export async function getIdleLockPolicy(
  userId: string,
  executor?: Executor,
): Promise<IdleLockPolicy> {
  const [flags, chosen] = await Promise.all([
    executor ? loadFlags(userId, executor) : getFlags(userId),
    executor
      ? executor
          .select({ idleLockMinutes: userSettings.idleLockMinutes })
          .from(userSettings)
          .where(eq(userSettings.userId, userId))
          .limit(1)
          .then(([row]) => row?.idleLockMinutes)
      : settingsRowOf(userId).then((row) => row?.idleLockMinutes),
  ]);
  const minutes = effectiveIdleMinutes(
    toIdleLockChoice(chosen),
    readIdleLockCapSeconds(),
  );
  if (flags.bloqueio_inatividade && minutes !== null) {
    return { enabled: true, minutes };
  }
  return { enabled: false, minutes };
}

/**
 * Records that the session was used at `now`, at most every 30 seconds
 * (more often for a short window: touchIntervalMs), and
 * returns the activity written (null when nothing was written). One
 * conditional UPDATE: with `minutes`, a session that is already locked is
 * never brought back by a request racing the lock. `updated_at` stays as it
 * was (Sessões ativas reads it). No transaction.
 */
export async function touchSessionActivity(
  input: {
    sessionId: string;
    userId: string;
    now: Date;
    minutes: number | null;
  },
  executor: Executor = db,
): Promise<Date | null> {
  const { sessionId, userId, now, minutes } = input;
  const touchBefore = new Date(now.getTime() - touchIntervalMs(minutes));
  const conditions = [
    eq(session.id, sessionId),
    eq(session.userId, userId),
    or(isNull(session.lastActiveAt), lt(session.lastActiveAt, touchBefore)),
  ];
  if (minutes !== null) {
    const idleSince = new Date(now.getTime() - minutes * 60_000);
    conditions.push(
      sql`coalesce(${session.lastActiveAt}, ${session.createdAt}) > ${idleSince.toISOString()}::timestamptz`,
    );
  }
  const [row] = await executor
    .update(session)
    .set({ lastActiveAt: now, updatedAt: sql`${session.updatedAt}` })
    .where(and(...conditions))
    .returning({ lastActiveAt: session.lastActiveAt });
  return row?.lastActiveAt ?? null;
}

/**
 * Saves "Bloqueio automático" on the account (every device follows it); 0 is
 * "Nunca".
 */
export async function setIdleLockMinutes(
  userId: string,
  minutes: IdleLockChoice,
  executor: Executor = db,
): Promise<void> {
  await executor
    .insert(userSettings)
    .values({ userId, idleLockMinutes: minutes })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { idleLockMinutes: minutes, updatedAt: new Date() },
    });
}

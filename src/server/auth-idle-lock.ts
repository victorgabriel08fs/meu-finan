// The idle lock inside Better Auth (doc 01 §11.3), wired in the `before` hook
// of src/server/auth.ts: a locked session reaches only reading itself,
// signing out and signing in again, and a passkey sign-in must carry user
// verification. Runs before the endpoint, outside any transaction, so the
// global client is safe here. The pure rules live in
// src/lib/security/idle-lock.ts.
import "server-only";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { PASSKEY_SIGN_IN_PATH } from "@/lib/admin/second-factor";
import {
  idleRemainingMs,
  LOCK_ALLOWED_AUTH_PATHS,
  PASSKEY_UV_REQUIRED,
  PASSKEY_UV_REQUIRED_MESSAGE,
  SESSION_LOCKED,
  SESSION_LOCKED_MESSAGE,
} from "@/lib/security/idle-lock";
import { db } from "@/server/db/client";
import { getIdleLockPolicy } from "@/server/domain/session-activity";
import { resetPinAttempts } from "@/server/domain/session-pin";
import { logEvent, requestMeta } from "@/server/observability/log";
import { hasUserVerification } from "@/server/security/passkey-uv";

type AuthContext = Parameters<typeof getSessionFromCtx>[0];

/**
 * Hook `before`: refuses every endpoint outside LOCK_ALLOWED_AUTH_PATHS
 * (registering a passkey, changing the password, linking Google, listing or
 * ending sessions…) to a locked session, with 403 SESSION_LOCKED. Fails
 * closed: an endpoint added later is refused until it is listed. Signed out:
 * the endpoint answers for itself.
 */
export async function guardLockedSession(ctx: AuthContext): Promise<void> {
  if (LOCK_ALLOWED_AUTH_PATHS.includes(ctx.path)) return;
  const current = await getSessionFromCtx(ctx, { disableRefresh: true });
  if (!current) return;
  const policy = await getIdleLockPolicy(current.user.id, db);
  if (!policy.enabled) return;
  const remaining = idleRemainingMs({
    lastActiveAt: current.session.lastActiveAt as Date | null | undefined,
    createdAt: current.session.createdAt,
    now: new Date(),
    minutes: policy.minutes,
  });
  if (remaining > 0) return;
  throw APIError.from("FORBIDDEN", {
    code: SESSION_LOCKED,
    message: SESSION_LOCKED_MESSAGE,
  });
}

/**
 * Hook `before`: a passkey sign-in (in /entrar, the unlock or the
 * confirmation of Administração) must have asked for Face ID, a fingerprint
 * or the PIN, or whoever holds the unlocked device signs in with a touch.
 * The plugin itself only prefers it. Logged here: a refusal in the `before`
 * hook never reaches the `after` hook's access log.
 */
export function requirePasskeyUserVerification(ctx: AuthContext): void {
  if (ctx.path !== PASSKEY_SIGN_IN_PATH) return;
  const body = ctx.body as
    | { response?: { response?: { authenticatorData?: unknown } } }
    | undefined;
  if (hasUserVerification(body?.response?.response?.authenticatorData)) return;
  try {
    logEvent(
      "auth.sign_in_failed",
      {
        method: "passkey",
        status: 403,
        code: PASSKEY_UV_REQUIRED,
        ...requestMeta(ctx.headers ?? ctx.request?.headers),
      },
      "warn",
    );
  } catch {
    // Logging never changes the answer.
  }
  throw APIError.from("FORBIDDEN", {
    code: PASSKEY_UV_REQUIRED,
    message: PASSKEY_UV_REQUIRED_MESSAGE,
  });
}

/** Sign-ins that clear the wrong PIN attempts (the PIN's way out). */
const PIN_RESET_PATHS: readonly string[] = [
  "/sign-in/email",
  PASSKEY_SIGN_IN_PATH,
  "/callback/:id",
];

/**
 * Hook `after`: a real sign-in (password, passkey or Google) clears the
 * person's wrong PIN attempts, unblocking the PIN. Outside any transaction;
 * never throws: the sign-in already succeeded.
 */
export async function resetPinAttemptsAfterSignIn(
  ctx: AuthContext,
): Promise<void> {
  if (!PIN_RESET_PATHS.includes(ctx.path)) return;
  const created = ctx.context.newSession;
  if (!created) return;
  try {
    await resetPinAttempts(created.user.id, db);
  } catch (error) {
    ctx.context.logger.error(
      "[auth] could not clear the PIN attempts",
      error instanceof Error ? error.message : error,
    );
  }
}

// Data Access Layer: the real authorization check (doc 01 §11.5). Every page,
// Server Action and Route Handler that touches user data goes through here;
// src/proxy.ts only redirects optimistically.
//
// Reads request headers, so call it only inside <Suspense> (Cache Components),
// or at the top of a blocking page (`export const instant = false`).
import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { hasAdminRole, toUserRole, type UserRole } from "@/lib/admin/roles";
import {
  type AdminSecondFactor,
  type AdminSectionPath,
  adminGatePath,
  adminSecondFactor,
} from "@/lib/admin/second-factor";
import { defaultFlags, type Flags } from "@/lib/flags/registry";
import { needsLegalAcceptance } from "@/lib/legal/version";
import {
  idleRemainingMs,
  REQUEST_PATH_HEADER,
  SESSION_LOCKED_MESSAGE,
  shouldTouchActivity,
  touchIntervalMs,
  unlockPath,
} from "@/lib/security/idle-lock";
import type { PinStatus } from "@/lib/security/pin";
import { isRecentSignIn } from "@/lib/security/recent-sign-in";
import { auth } from "@/server/auth";
import { DomainError } from "@/server/domain/errors";
import { countUserPasskeys } from "@/server/domain/passkeys";
import {
  getIdleLockPolicy,
  touchSessionActivity,
} from "@/server/domain/session-activity";
import { getPinStatus } from "@/server/domain/session-pin";
import { getFlags } from "@/server/flags";
import { safeRedirectPath } from "@/server/security/guards";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /** Version of the terms and privacy policy accepted, or null. */
  legalVersion: string | null;
};

type AuthSessionResult = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

/**
 * The session of the request and the idle lock (doc 01 §11.3):
 * - signed-out: no session, an expired one, or a deactivated account (a
 *   sign-in racing the deactivation could leave a session behind);
 * - locked: the session was idle for longer than the person's time, with the
 *   flag bloqueio_inatividade on; only /desbloquear, the PIN unlock and the
 *   sign-in answer it;
 * - active: `lock` is the time left, or null with the flag off.
 * There is no cookie cache, so the user row (role, ban) is read fresh on
 * every request. Deduplicated per request.
 */
export type SessionState =
  | { status: "signed-out" }
  | { status: "locked"; session: AuthSessionResult; minutes: number }
  | {
      status: "active";
      session: AuthSessionResult;
      lock: { minutes: number; remainingMs: number } | null;
    };

export const getSessionState = cache(async (): Promise<SessionState> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.banned) return { status: "signed-out" };
  const policy = await getIdleLockPolicy(session.user.id);
  if (!policy.enabled) return { status: "active", session, lock: null };
  const remainingMs = idleRemainingMs({
    lastActiveAt: session.session.lastActiveAt,
    createdAt: session.session.createdAt,
    now: new Date(),
    minutes: policy.minutes,
  });
  if (remainingMs <= 0) {
    return { status: "locked", session, minutes: policy.minutes };
  }
  return {
    status: "active",
    session,
    lock: { minutes: policy.minutes, remainingMs },
  };
});

/**
 * The current session, or null when signed out or locked: every loader,
 * route and check built on it treats a locked session as no session.
 */
export const getSession = cache(async () => {
  const state = await getSessionState();
  return state.status === "active" ? state.session : null;
});

/**
 * Counts the request as use of the session (page loads, Server Actions, the
 * client's pulse; never background reads): writes the activity at most every
 * 30 seconds, even with the flag off, so turning it on locks nobody at once.
 * Returns the time left, or null when nothing locks. Once per request.
 */
export const markActive = cache(
  async (): Promise<{ minutes: number; remainingMs: number } | null> => {
    const state = await getSessionState();
    if (state.status !== "active") return null;
    const now = new Date();
    const { session } = state.session;
    let lastActiveAt = session.lastActiveAt ?? null;
    const minutesOrNull = state.lock?.minutes ?? null;
    if (
      shouldTouchActivity(lastActiveAt, now, touchIntervalMs(minutesOrNull))
    ) {
      const written = await touchSessionActivity({
        sessionId: session.id,
        userId: session.userId,
        now,
        minutes: minutesOrNull,
      });
      if (written) lastActiveAt = written;
    }
    if (!state.lock) return null;
    const { minutes } = state.lock;
    return {
      minutes,
      remainingMs: idleRemainingMs({
        lastActiveAt,
        createdAt: session.createdAt,
        now,
        minutes,
      }),
    };
  },
);

/**
 * The path of the page being requested, for the way back from /desbloquear:
 * set by src/proxy.ts (overwriting anything the client sent) and validated
 * again here. Início without it.
 */
async function currentRequestPath(): Promise<string> {
  return safeRedirectPath((await headers()).get(REQUEST_PATH_HEADER));
}

type SessionUser = AuthSessionResult["user"];

function toCurrentUser(user: SessionUser): CurrentUser {
  const { id, name, email, role, legalVersion } = user;
  return {
    id,
    name,
    email,
    role: toUserRole(role),
    legalVersion: legalVersion ?? null,
  };
}

type GateOptions = {
  /**
   * What a locked session gets: pages go to /desbloquear (and come back);
   * Server Actions refuse with SESSION_LOCKED_MESSAGE instead, so the screen
   * keeps what was typed.
   */
  locked?: "redirect" | "refuse";
};

/**
 * The signed-in user, whether or not they accepted the current terms;
 * redirects to /entrar when there is no valid session and to /desbloquear
 * when it is locked, then counts the request as use. Only /aceitar-termos
 * and its action use it: everything else goes through {@link requireUser}.
 */
export async function requireSignedIn(
  options: GateOptions = {},
): Promise<CurrentUser> {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/entrar");
  if (state.status === "locked") {
    if (options.locked === "refuse") {
      throw new DomainError(SESSION_LOCKED_MESSAGE);
    }
    redirect(unlockPath(await currentRequestPath()));
  }
  await markActive();
  return toCurrentUser(state.session.user);
}

/**
 * The signed-in user; redirects to /entrar when there is no valid session,
 * to /desbloquear when it is locked, and to /aceitar-termos when they have
 * not accepted the current version of the terms and privacy policy (doc 01
 * §11.8), in this order.
 */
export async function requireUser(
  options: GateOptions = {},
): Promise<CurrentUser> {
  const user = await requireSignedIn(options);
  if (needsLegalAcceptance(user.legalVersion)) redirect("/aceitar-termos");
  return user;
}

/**
 * The signed-in user and whether they signed in within the last few minutes
 * (src/lib/security/recent-sign-in.ts), for exporting or deleting their data;
 * null when signed out. The session is created at sign-in and never renewed
 * in place, so its createdAt is the moment of the sign-in.
 */
export async function getRecentSignIn(): Promise<{
  user: CurrentUser;
  recent: boolean;
} | null> {
  const session = await getSession();
  if (!session) return null;
  return {
    user: toCurrentUser(session.user),
    recent: isRecentSignIn(new Date(session.session.createdAt), new Date()),
  };
}

/**
 * The signed-in administrator and what their session still needs to open
 * Administração (doc 01 §11.9), or null for anyone else (an administrator who
 * has not accepted the current terms included). For navigation and the
 * confirmation screen only: it never authorizes anything.
 */
export const getAdminAccess = cache(
  async (): Promise<{
    user: CurrentUser;
    secondFactor: AdminSecondFactor;
  } | null> => {
    const session = await getSession();
    if (!session || !hasAdminRole(session.user.role)) return null;
    const user = toCurrentUser(session.user);
    if (needsLegalAcceptance(user.legalVersion)) return null;
    const { passkeyVerifiedAt } = session.session;
    // The passkeys are counted only when the session is not confirmed.
    const passkeyCount = passkeyVerifiedAt
      ? 0
      : await countUserPasskeys(session.user.id);
    return {
      user,
      secondFactor: adminSecondFactor({ passkeyVerifiedAt, passkeyCount }),
    };
  },
);

/**
 * The signed-in administrator whose session was opened (or confirmed) with a
 * passkey, or null for anyone else, including an administrator who signed in
 * with a password. `adminAction` relies on it; a locked session is refused
 * with SESSION_LOCKED_MESSAGE.
 */
export async function getAdmin(): Promise<CurrentUser | null> {
  if ((await getSessionState()).status === "locked") {
    throw new DomainError(SESSION_LOCKED_MESSAGE);
  }
  const access = await getAdminAccess();
  return access?.secondFactor === "ok" ? access.user : null;
}

/**
 * For the pages of Administração: signed out goes to /entrar, anyone who is
 * not an administrator gets the 404 page (notFound), and an administrator
 * whose session was not confirmed with a passkey goes to the confirmation
 * screen, which returns to `returnTo`; all before any data is read. Like
 * requireUser, call it inside <Suspense>; once the response is streaming, the
 * status stays 200 while the 404 page replaces the content.
 */
export async function requireAdmin(
  returnTo: AdminSectionPath,
): Promise<CurrentUser> {
  await requireUser();
  const access = await getAdminAccess();
  if (!access) notFound();
  if (access.secondFactor !== "ok") redirect(adminGatePath(returnTo));
  return access.user;
}

/**
 * The signed-in person's flags for FlagsProvider (the app shell creates the
 * promise without awaiting it; Client Components read it inside <Suspense>).
 * Signed out or locked: the registry defaults.
 */
export async function getViewerFlags(): Promise<Flags> {
  const session = await getSession();
  return session ? getFlags(session.user.id) : defaultFlags();
}

export type UnlockState =
  | { status: "signed-out" }
  | { status: "active" }
  | {
      status: "locked";
      user: CurrentUser;
      minutes: number;
      hasPasskey: boolean;
      pin: PinStatus;
    };

/**
 * Only for /desbloquear: who the locked session belongs to and how they can
 * confirm. Never counts as use and never authorizes anything else.
 */
export async function getUnlockState(): Promise<UnlockState> {
  const state = await getSessionState();
  if (state.status !== "locked") return { status: state.status };
  const [passkeys, pin] = await Promise.all([
    countUserPasskeys(state.session.user.id),
    getPinStatus(state.session.user.id),
  ]);
  return {
    status: "locked",
    user: toCurrentUser(state.session.user),
    minutes: state.minutes,
    hasPasskey: passkeys > 0,
    pin,
  };
}

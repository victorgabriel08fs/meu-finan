"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { IDLE_LOCK_CHOICES } from "@/lib/security/idle-lock";
import { RECENT_SIGN_IN_REQUIRED } from "@/lib/security/recent-sign-in";
import { getSessionState, markActive } from "@/server/dal";
import { setIdleLockMinutes } from "@/server/domain/session-activity";
import {
  checkCurrentPin,
  removePin,
  savePin,
  unlockWithPin,
} from "@/server/domain/session-pin";
import { logEvent, requestMeta } from "@/server/observability/log";
import {
  ActionError,
  actionClient,
  authAction,
  flaggedAction,
  lockedSessionAction,
} from "@/server/safe-action";
import { throttle } from "@/server/security/throttle";

const pinSchema = z.string().regex(/^\d{6}$/);

export type SessionPulse =
  | { status: "signed-out" }
  | { status: "locked" }
  | { status: "active"; lock: { minutes: number; remainingMs: number } | null };

/**
 * The idle lock's pulse (doc 01 §11.3): the client reports an interaction,
 * at most once a minute, and learns how long is left. Not `authAction`: it
 * must also answer a locked session, which it never brings back (nothing is
 * written then). It counts as use only for an active session. No refresh():
 * nothing on screen changes. The session comes from the cookie; there is no
 * input.
 */
export const sessionPulseAction = actionClient.action(
  async (): Promise<SessionPulse> => {
    const state = await getSessionState();
    if (state.status !== "active") return { status: state.status };
    return { status: "active", lock: await markActive() };
  },
);

/**
 * "Bloqueio automático" in Ajustes › Segurança (doc 02 §6.14): saved on the
 * account, for every device; 0 is "Nunca". Only with the flag
 * bloqueio_inatividade.
 */
export const setIdleLockMinutesAction = flaggedAction(
  "bloqueio_inatividade",
  "O bloqueio automático não está disponível.",
)
  .inputSchema(
    z.object({
      minutes: z.literal(IDLE_LOCK_CHOICES),
    }),
  )
  .action(async ({ parsedInput: { minutes }, ctx: { user } }) => {
    await setIdleLockMinutes(user.id, minutes);
    refresh();
  });

export type PinUnlockResult =
  | { status: "unlocked"; lock: { minutes: number; remainingMs: number } }
  | { status: "active" }
  | { status: "signed-out" }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "blocked" }
  | { status: "no-pin" }
  | { status: "throttled"; retryAfterSeconds: number };

/**
 * Unlocks the idle lock with the PIN (doc 01 §11.3), keeping the same
 * session: only its last activity is written (and its passkey confirmation
 * of Administração dropped). The session and the person come from the
 * cookie; an active session answers `active` without spending an attempt.
 * No refresh(): the layer refreshes when it closes and /desbloquear loads
 * the page again. Never logs the PIN.
 */
export const unlockWithPinAction = lockedSessionAction
  .inputSchema(z.object({ pin: pinSchema }))
  .action(
    async ({
      parsedInput: { pin },
      ctx: { state },
    }): Promise<PinUnlockResult> => {
      if (state.status !== "locked") return { status: state.status };
      const { user, session } = state.session;
      const meta = { userId: user.id, ...requestMeta(await headers()) };
      const limit = await throttle(`pin-unlock:${user.id}`, {
        windowSeconds: 60,
        max: 10,
      });
      if (!limit.ok) {
        logEvent(
          "auth.pin_unlock_failed",
          { code: "throttled", ...meta },
          "warn",
        );
        return {
          status: "throttled",
          retryAfterSeconds: limit.retryAfterSeconds,
        };
      }
      const outcome = await unlockWithPin({
        userId: user.id,
        sessionId: session.id,
        pin,
        now: new Date(),
      });
      switch (outcome.status) {
        case "unlocked":
          logEvent("auth.pin_unlock", meta);
          return {
            status: "unlocked",
            lock: {
              minutes: state.minutes,
              remainingMs: state.minutes * 60_000,
            },
          };
        case "wrong":
          logEvent(
            "auth.pin_unlock_failed",
            { code: "wrong", attemptsLeft: outcome.attemptsLeft, ...meta },
            "warn",
          );
          return outcome;
        case "blocked":
          logEvent(
            "auth.pin_unlock_failed",
            { code: "blocked", attemptsLeft: 0, ...meta },
            "warn",
          );
          if (outcome.now) logEvent("auth.pin_blocked", meta, "warn");
          return { status: "blocked" };
        default:
          return outcome;
      }
    },
  );

export type SetPinResult =
  | { status: "saved"; mode: "create" | "change" | "reset" }
  | { status: "wrong-current"; attemptsLeft: number }
  | { status: "blocked" };

/**
 * Creates, changes or resets the unlock PIN (Ajustes › Segurança, or right
 * after unlocking with the passkey or the password). Without the current PIN
 * it needs a sign-in from the last 24 hours (RECENT_SIGN_IN_REQUIRED). A
 * wrong current PIN is an answer, not an error, so the sheet shows it inline.
 */
export const setPinAction = flaggedAction(
  "bloqueio_inatividade",
  "O bloqueio automático não está disponível.",
)
  .inputSchema(z.object({ pin: pinSchema, currentPin: pinSchema.optional() }))
  .action(
    async ({
      parsedInput: { pin, currentPin },
      ctx: { user },
    }): Promise<SetPinResult> => {
      const state = await getSessionState();
      if (state.status !== "active")
        throw new ActionError(RECENT_SIGN_IN_REQUIRED);
      const meta = { userId: user.id, ...requestMeta(await headers()) };
      const limit = await throttle(`pin-set:${user.id}`, {
        windowSeconds: 600,
        max: 10,
      });
      if (!limit.ok) {
        throw new ActionError(
          "Muitas tentativas. Espere alguns minutos e tente de novo.",
        );
      }
      const outcome = await savePin({
        userId: user.id,
        pin,
        currentPin,
        sessionCreatedAt: new Date(state.session.session.createdAt),
        now: new Date(),
      });
      if (outcome.status === "reauth") {
        throw new ActionError(RECENT_SIGN_IN_REQUIRED);
      }
      if (outcome.status === "blocked") {
        if (outcome.now) logEvent("auth.pin_blocked", meta, "warn");
        return { status: "blocked" };
      }
      if (outcome.status === "saved") {
        logEvent("auth.pin_set", { mode: outcome.mode, ...meta });
        refresh();
      }
      return outcome;
    },
  );

export type VerifyPinResult =
  | { status: "ok" }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "blocked" }
  | { status: "no-pin" };

/**
 * First step of "Trocar PIN": tells whether the current PIN is right, so the
 * sheet can say so before asking for the new one. It only reads: no token is
 * issued, and setPinAction checks the current PIN again on save (the client
 * is never trusted). Same attempt counter as the unlock.
 */
export const verifyCurrentPinAction = flaggedAction(
  "bloqueio_inatividade",
  "O bloqueio automático não está disponível.",
)
  .inputSchema(z.object({ pin: pinSchema }))
  .action(
    async ({
      parsedInput: { pin },
      ctx: { user },
    }): Promise<VerifyPinResult> => {
      const limit = await throttle(`pin-set:${user.id}`, {
        windowSeconds: 600,
        max: 10,
      });
      if (!limit.ok) {
        throw new ActionError(
          "Muitas tentativas. Espere alguns minutos e tente de novo.",
        );
      }
      const outcome = await checkCurrentPin(user.id, pin);
      if (outcome.status === "blocked") {
        if (outcome.now) {
          logEvent(
            "auth.pin_blocked",
            { userId: user.id, ...requestMeta(await headers()) },
            "warn",
          );
        }
        return { status: "blocked" };
      }
      return outcome;
    },
  );

/**
 * Removes the unlock PIN. No flag and no new sign-in: it only makes the
 * unlock stronger.
 */
export const removePinAction = authAction.action(async ({ ctx: { user } }) => {
  await removePin(user.id);
  logEvent("auth.pin_removed", {
    userId: user.id,
    ...requestMeta(await headers()),
  });
  refresh();
});

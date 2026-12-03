"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { IDLE_LOCK_MINUTES } from "@/lib/security/idle-lock";
import { getSessionState, markActive } from "@/server/dal";
import { setIdleLockMinutes } from "@/server/domain/session-activity";
import { actionClient, flaggedAction } from "@/server/safe-action";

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
 * account, for every device. Only with the flag bloqueio_inatividade.
 */
export const setIdleLockMinutesAction = flaggedAction(
  "bloqueio_inatividade",
  "O bloqueio automático não está disponível.",
)
  .inputSchema(
    z.object({
      minutes: z.literal(IDLE_LOCK_MINUTES),
    }),
  )
  .action(async ({ parsedInput: { minutes }, ctx: { user } }) => {
    await setIdleLockMinutes(user.id, minutes);
    refresh();
  });

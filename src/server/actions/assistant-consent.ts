"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  ASSISTANT_CONSENT_CHECK,
  ASSISTANT_REVOKE_MISMATCH,
  matchesRevokeWord,
} from "@/lib/legal/assistant-consent";
import {
  grantAssistantConsent,
  revokeAssistantConsent,
} from "@/server/domain/assistant-consent";
import { ActionError, authAction } from "@/server/safe-action";
import { throttle } from "@/server/security/throttle";
import { assistantFlagAction } from "./assistant-action";

// The Assistente's consent (LGPD art. 11, I). The person always comes from the
// session; the version is checked against the server's constant.

/**
 * /assistente/autorizar: consents to the version the screen showed. Needs the
 * flag, not a consent (it is how one gets one). No refresh: it would rerun
 * the page, whose gate redirects before "Autorizado" shows; the client opens
 * the Assistente itself a moment later.
 */
export const grantAssistantConsentAction = assistantFlagAction
  .inputSchema(
    z.object({
      version: z.string().max(20),
      accepted: z.literal(true, { error: ASSISTANT_CONSENT_CHECK }),
    }),
  )
  .action(async ({ parsedInput: { version }, ctx: { user } }) => {
    await grantAssistantConsent(user.id, version);
    return { ok: true as const };
  });

/**
 * Ajustes › Assistente: revokes the consent and erases the records, confirmed
 * by typing "apagar". Without the flag (revoking never depends on it) and
 * without a recent sign-in (as easy as consenting, LGPD art. 8º, §5º); the
 * idle lock and the throttle hold an accidental tap.
 */
export const revokeAssistantConsentAction = authAction
  .inputSchema(z.object({ confirm: z.string().max(40) }))
  .action(async ({ parsedInput: { confirm }, ctx: { user } }) => {
    if (!matchesRevokeWord(confirm)) {
      throw new ActionError(ASSISTANT_REVOKE_MISMATCH);
    }
    const limit = await throttle(`assistant-revoke:${user.id}`, {
      windowSeconds: 600,
      max: 5,
    });
    if (!limit.ok) {
      throw new ActionError(
        "Muitas tentativas. Espere alguns minutos e tente de novo.",
      );
    }
    const result = await revokeAssistantConsent(user.id);
    refresh();
    return result;
  });

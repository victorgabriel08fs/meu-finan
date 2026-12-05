// The action clients of the Assistente (flag `assistente_pessoal`, doc 02
// §6.21). Its own file: a "use server" file may only export async functions.
import "server-only";
import {
  ASSISTANT_CONSENT_REQUIRED,
  needsAssistantConsent,
} from "@/lib/legal/assistant-consent";
import { getAssistantConsent } from "@/server/domain/assistant-consent";
import { ActionError, flaggedAction } from "@/server/safe-action";

export const ASSISTANT_OFF = "O Assistente não está disponível.";

/** Only /assistente/autorizar: the flag, not the consent. */
export const assistantFlagAction = flaggedAction(
  "assistente_pessoal",
  ASSISTANT_OFF,
);

/**
 * Every other action of the Assistente: the flag and a current consent,
 * checked before the input is parsed.
 */
export const assistantAction = assistantFlagAction.use(
  async ({ next, ctx }) => {
    if (needsAssistantConsent(await getAssistantConsent(ctx.user.id))) {
      throw new ActionError(ASSISTANT_CONSENT_REQUIRED);
    }
    return next();
  },
);

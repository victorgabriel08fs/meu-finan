// The Assistente's gate on the server (flag `assistente_pessoal` and its own
// consent, LGPD art. 11, I): its pages call `requireAssistant()` inside
// <Suspense>, the Início's cards read `getAssistantAccess().ready`, and its
// actions go through `assistantAction` (src/server/actions/assistant-action.ts).
import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import {
  ASSISTANT_CONSENT_PATH,
  type AssistantConsentState,
  needsAssistantConsent,
} from "@/lib/legal/assistant-consent";
import { type CurrentUser, requireUser } from "@/server/dal";
import { getAssistantConsent } from "@/server/domain/assistant-consent";
import { isFlagEnabled } from "@/server/flags";

export type AssistantAccess = {
  flag: boolean;
  consent: AssistantConsentState;
  /** The flag and a current consent: the area opens. */
  ready: boolean;
};

/** Memoised for the request: the layout and the page read once. */
export const getAssistantAccess = cache(
  async (userId: string): Promise<AssistantAccess> => {
    const [flag, consent] = await Promise.all([
      isFlagEnabled("assistente_pessoal", userId),
      getAssistantConsent(userId),
    ]);
    return { flag, consent, ready: flag && !needsAssistantConsent(consent) };
  },
);

/**
 * Pages of the Assistente, inside <Suspense>: no flag → 404; no consent (or
 * one to an older text) → /assistente/autorizar.
 */
export async function requireAssistant(): Promise<CurrentUser> {
  const user = await requireUser();
  const access = await getAssistantAccess(user.id);
  if (!access.flag) notFound();
  if (!access.ready) redirect(ASSISTANT_CONSENT_PATH);
  return user;
}

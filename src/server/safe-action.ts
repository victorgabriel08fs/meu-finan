// Server Action clients (next-safe-action). Every action that reads or writes
// a user's data uses `authAction`, which checks the session on the server;
// the actions of Administração use `adminAction`, which also checks the role.
// A session locked by the idle lock (doc 01 §11.3) is refused by all of them
// with SESSION_LOCKED_MESSAGE, before the input is parsed and without a
// redirect, so the screen keeps what was typed.
import "server-only";
import { createSafeActionClient } from "next-safe-action";
import type { FlagKey } from "@/lib/flags/registry";
import { RECENT_SIGN_IN_REQUIRED } from "@/lib/security/recent-sign-in";
import {
  getAdmin,
  getRecentSignIn,
  getSessionState,
  requireSignedIn,
  requireUser,
} from "@/server/dal";
import { DomainError, NOT_ALLOWED } from "@/server/domain/errors";
import { isFlagEnabled } from "@/server/flags";
import { captureServerError } from "@/server/observability/sentry";

/** An error whose message is safe to show to the user (pt-BR). */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionError";
  }
}

export const actionClient = createSafeActionClient({
  // { formErrors: string[], fieldErrors: { [field]: string[] } } on the client.
  defaultValidationErrorsShape: "flattened",
  handleServerError(error) {
    if (error instanceof ActionError || error instanceof DomainError) {
      return error.message;
    }
    console.error("[action]", error);
    captureServerError(error, { kind: "action" });
    return "Algo deu errado. Tente novamente.";
  },
});

export const authAction = actionClient.use(async ({ next }) => {
  const user = await requireUser({ locked: "refuse" });
  return next({ ctx: { user } });
});

/**
 * Only for unlocking with the PIN (doc 01 §11.3): hands over the session
 * state, whatever it is, and the action decides. The only client besides the
 * pulse that accepts a locked session; it never counts as use.
 */
export const lockedSessionAction = actionClient.use(async ({ next }) => {
  const state = await getSessionState();
  return next({ ctx: { state } });
});

/**
 * Only for accepting the terms (/aceitar-termos): checks the session but not
 * the accepted version, which `authAction` requires.
 */
export const signedInAction = actionClient.use(async ({ next }) => {
  const user = await requireSignedIn({ locked: "refuse" });
  return next({ ctx: { user } });
});

/**
 * Actions of Administração. The role is read again from the database on every
 * call (the session lookup has no cookie cache), and the session must have
 * been opened or confirmed with a passkey (doc 01 §11.9), before the input is
 * even parsed; the domain re-checks the role inside the transaction that makes
 * the change.
 */
export const adminAction = actionClient.use(async ({ next }) => {
  const admin = await getAdmin();
  if (!admin) throw new ActionError(NOT_ALLOWED);
  return next({ ctx: { admin } });
});

/**
 * `authAction` for a feature behind a flag (doc 01 §11.10): refuses on the
 * server when the flag is off for the signed-in user, whatever the UI shows.
 */
export function flaggedAction(key: FlagKey, offMessage: string) {
  return authAction.use(async ({ next, ctx }) => {
    if (!(await isFlagEnabled(key, ctx.user.id))) {
      throw new ActionError(offMessage);
    }
    return next();
  });
}

/**
 * `authAction` that also needs a recent sign-in (Ajustes › Dados: excluir
 * minha conta). Refuses with RECENT_SIGN_IN_REQUIRED, which the client
 * recognises to offer "Sair e entrar de novo".
 */
export const recentSignInAction = authAction.use(async ({ next }) => {
  const signIn = await getRecentSignIn();
  if (!signIn?.recent) throw new ActionError(RECENT_SIGN_IN_REQUIRED);
  return next();
});

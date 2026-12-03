import { unstable_rethrow } from "next/navigation";
import { getSessionState, markActive } from "@/server/dal";
import { unlockOptions } from "@/server/unlock-options";
import { IdleLockGuard, type IdleLockGuardProps } from "./idle-lock-guard";

/**
 * Server half of the idle lock over the app (doc 01 §11.3): render it inside
 * <Suspense fallback={null}> in the layouts of signed-in screens (never the
 * root layout: the homepage and the terms are static). Only with an active
 * session and the flag bloqueio_inatividade on; the time left comes from the
 * server. The page itself already refused a locked session. A failed read
 * renders nothing: the server still decides on every request.
 */
export async function IdleLockLoader() {
  let props: IdleLockGuardProps;
  try {
    const state = await getSessionState();
    if (state.status !== "active" || !state.lock) return null;
    const lock = await markActive();
    if (!lock) return null;
    const { user } = state.session;
    props = {
      userId: user.id,
      name: user.name,
      email: user.email,
      minutes: lock.minutes,
      initialRemainingMs: lock.remainingMs,
      ...(await unlockOptions(user.id)),
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      "[idle-lock] could not load",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
  return <IdleLockGuard {...props} />;
}

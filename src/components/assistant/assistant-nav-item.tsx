import { AssistantSideNavLink } from "@/components/app/side-nav";
import { getSession } from "@/server/dal";
import { isFlagEnabled } from "@/server/flags";

/**
 * "Assistente" in the desktop sidebar, only with assistente_pessoal. Reads
 * the session, so the app shell renders it inside <Suspense>.
 */
export async function AssistantNavItem() {
  const session = await getSession();
  if (!session) return null;
  const enabled = await isFlagEnabled("assistente_pessoal", session.user.id);
  return enabled ? <AssistantSideNavLink /> : null;
}

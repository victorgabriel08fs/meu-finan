import { isMoodCheckInTime } from "@/lib/mood/levels";
import { getAssistantAccess } from "@/server/assistant-gate";
import { getSession } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { getMoodEntry } from "@/server/domain/mood";
import { MoodCheckInCard } from "./mood-check-in-card";

/**
 * "Como você está hoje?" on the Início (doc 02 §6.21), only with
 * assistente_pessoal and its consent and from 14h local time (`MOOD_CHECK_IN_FROM_HOUR`). With today recorded the card renders nothing, but stays
 * mounted, so after a save it can say thanks and fold away instead of
 * vanishing with the refresh. Reads the session: render inside <Suspense>.
 */
export async function MoodCheckIn() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;
  if (!(await getAssistantAccess(userId)).ready) return null;
  const ctx = await getUserContext(userId);
  if (!isMoodCheckInTime(Date.now(), ctx.timeZone)) return null;
  const today = await getMoodEntry(ctx, ctx.todayIso);
  return <MoodCheckInCard day={ctx.todayIso} pending={today === null} />;
}

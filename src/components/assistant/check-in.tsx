import { localHourIn } from "@/lib/notifications/assistant";
import { checkInSteps } from "@/lib/sleep/rules";
import { getAssistantAccess } from "@/server/assistant-gate";
import { getSession } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { getMoodEntry } from "@/server/domain/mood";
import { getSleepEntry, lastSleepMinutes } from "@/server/domain/sleep";
import { CheckInCard } from "./check-in-card";

/**
 * The Início's check-in (doc 02 §6.21), only with assistente_pessoal and its
 * consent: from 5h local time "Como foi a noite?", from 14h "Como você está
 * hoje?" first and then the night, each only while missing
 * (`checkInSteps`). With nothing missing the card renders nothing, but stays
 * mounted, so after a save it can say thanks and fold away instead of
 * vanishing with the refresh. Reads the session: render inside <Suspense>.
 */
export async function CheckIn() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;
  if (!(await getAssistantAccess(userId)).ready) return null;
  const ctx = await getUserContext(userId);
  const [mood, sleep, sleepDefault] = await Promise.all([
    getMoodEntry(ctx, ctx.todayIso),
    getSleepEntry(ctx, ctx.todayIso),
    lastSleepMinutes(ctx),
  ]);
  const steps = checkInSteps({
    localHour: localHourIn(Date.now(), ctx.timeZone),
    moodPending: mood === null,
    sleepPending: sleep === null,
  });
  return (
    <CheckInCard day={ctx.todayIso} steps={steps} sleepDefault={sleepDefault} />
  );
}

import { getSession } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { habitsToday } from "@/server/domain/habits";
import { isFlagEnabled } from "@/server/flags";
import { HabitsCheckInCard } from "./habits-check-in-card";

/**
 * "Hábitos de hoje" on the Início, only with assistente_pessoal. With nothing
 * pending the card renders nothing, but stays mounted, so after the last mark
 * it can say thanks and fold away instead of vanishing with the refresh.
 * Reads the session: render inside <Suspense>.
 */
export async function HabitsCheckIn() {
  const session = await getSession();
  if (!session) return null;
  const userId = session.user.id;
  if (!(await isFlagEnabled("assistente_pessoal", userId))) return null;
  const ctx = await getUserContext(userId);
  const { habits } = await habitsToday(ctx);
  return <HabitsCheckInCard today={ctx.todayIso} habits={habits} />;
}

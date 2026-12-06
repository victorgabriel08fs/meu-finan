import type { Metadata } from "next";
import { Suspense } from "react";
import { HabitsList } from "@/components/assistant/habits-list";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAssistant } from "@/server/assistant-gate";
import { getUserContext } from "@/server/domain/context";
import { habitsOverview } from "@/server/domain/habits";
import { habitReminderAccess } from "@/server/habit-reminders";

export const metadata: Metadata = { title: "Hábitos" };

/**
 * Hábitos (Assistente, behind assistente_pessoal): the active habits with
 * this week and the last 7 days, creating, ordering and the archived ones.
 */
export default function HabitosPage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<HabitsSkeleton />}>
        <Habits />
      </Suspense>
    </div>
  );
}

async function Habits() {
  const user = await requireAssistant();
  const ctx = await getUserContext(user.id);
  const [overview, reminders] = await Promise.all([
    habitsOverview(ctx),
    habitReminderAccess(user.id),
  ]);
  return (
    <>
      <h2 className="sr-only">Hábitos</h2>
      <HabitsList
        today={ctx.todayIso}
        active={overview.active}
        archived={overview.archived}
        limitReached={overview.limitReached}
        reminders={reminders}
      />
    </>
  );
}

/** The buttons and three rows (§5.17). */
function HabitsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-40 rounded-full" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </LoadingRegion>
  );
}

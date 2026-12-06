import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { HabitDetailView } from "@/components/assistant/habit-detail";
import { HabitMoodCard } from "@/components/assistant/habit-mood-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAssistant } from "@/server/assistant-gate";
import { getUserContext } from "@/server/domain/context";
import { habitDetail } from "@/server/domain/habits";
import { habitReminderAccess } from "@/server/habit-reminders";

// Static: the habit's name is sensitive and the title reaches the browser's
// history and third-party analytics.
export const metadata: Metadata = { title: "Hábito" };

/**
 * A habit (Assistente, behind assistente_pessoal): streaks, the last weeks
 * and how it goes with the mood. Anyone else's id, or one that is not a uuid,
 * is a 404.
 */
export default function HabitoPage({
  params,
}: PageProps<"/assistente/habitos/[id]">) {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<HabitSkeleton />}>
        <Habit params={params} />
      </Suspense>
    </div>
  );
}

async function Habit({
  params,
}: {
  params: PageProps<"/assistente/habitos/[id]">["params"];
}) {
  const user = await requireAssistant();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ctx = await getUserContext(user.id);
  const [detail, reminders] = await Promise.all([
    habitDetail(ctx, id),
    habitReminderAccess(user.id),
  ]);
  if (!detail) notFound();
  return (
    <HabitDetailView
      today={ctx.todayIso}
      habit={detail.habit}
      reminders={reminders}
    >
      <HabitMoodCard
        name={detail.habit.name}
        mood={detail.mood}
        noMood={detail.noMood}
      />
    </HabitDetailView>
  );
}

/** Header, the top row, the tiles and the calendar (§5.17). */
function HabitSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-28 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-40 rounded-chip" />
      </div>
      <Skeleton className="h-14 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Skeleton className="h-28 rounded-card" />
        <Skeleton className="h-28 rounded-card" />
        <Skeleton className="col-span-2 h-28 rounded-card lg:col-span-1" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </LoadingRegion>
  );
}

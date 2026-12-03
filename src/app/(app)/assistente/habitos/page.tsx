import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { HabitsList } from "@/components/assistant/habits-list";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { habitsOverview } from "@/server/domain/habits";
import { isFlagEnabled } from "@/server/flags";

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
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const ctx = await getUserContext(user.id);
  const overview = await habitsOverview(ctx);
  return (
    <>
      <PageHeader
        title="Hábitos"
        back={{ href: "/assistente", label: "Assistente" }}
      />
      <HabitsList
        today={ctx.todayIso}
        active={overview.active}
        archived={overview.archived}
        limitReached={overview.limitReached}
      />
    </>
  );
}

/** Header, the buttons and three rows (§5.17). */
function HabitsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-28 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-32 rounded-chip" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-40 rounded-full" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </LoadingRegion>
  );
}

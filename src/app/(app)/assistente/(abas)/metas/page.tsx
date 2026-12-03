import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PersonalGoalsList } from "@/components/assistant/personal-goals-list";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { listGoalOptions } from "@/server/domain/goals";
import { personalGoalsOverview } from "@/server/domain/personal-goals";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Metas pessoais" };

/**
 * Metas (Assistente, behind assistente_pessoal): the personal goals with
 * their steps' progress, creating (from a suggestion too), ordering, and the
 * done and archived ones.
 */
export default function MetasPage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<GoalsSkeleton />}>
        <Goals />
      </Suspense>
    </div>
  );
}

async function Goals() {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const ctx = await getUserContext(user.id);
  const [overview, financialOptions] = await Promise.all([
    personalGoalsOverview(ctx),
    listGoalOptions(ctx),
  ]);
  return (
    <>
      <h2 className="sr-only">Metas</h2>
      <PersonalGoalsList
        today={ctx.todayIso}
        active={overview.active}
        done={overview.done}
        archived={overview.archived}
        limitReached={overview.limitReached}
        financialOptions={financialOptions}
      />
    </>
  );
}

/** The button and three cards (§5.17). */
function GoalsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-36 rounded-full" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    </LoadingRegion>
  );
}

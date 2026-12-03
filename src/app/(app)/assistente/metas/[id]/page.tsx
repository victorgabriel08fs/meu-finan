import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { FinancialGoalLinkCard } from "@/components/assistant/financial-goal-link-card";
import { PersonalGoalDetailView } from "@/components/assistant/personal-goal-detail";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { listGoalOptions } from "@/server/domain/goals";
import { personalGoalDetail } from "@/server/domain/personal-goals";
import { isFlagEnabled } from "@/server/flags";

// Static: the goal's name is sensitive and the title reaches the browser's
// history and third-party analytics ("Meta" is the financial goal's).
export const metadata: Metadata = { title: "Meta pessoal" };

/**
 * A personal goal (Assistente, behind assistente_pessoal): its steps, the
 * deadline and pace, and the financial goal it points at. Anyone else's id,
 * or one that is not a uuid, is a 404.
 */
export default function MetaPessoalPage({
  params,
}: PageProps<"/assistente/metas/[id]">) {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<GoalSkeleton />}>
        <Goal params={params} />
      </Suspense>
    </div>
  );
}

async function Goal({
  params,
}: {
  params: PageProps<"/assistente/metas/[id]">["params"];
}) {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ctx = await getUserContext(user.id);
  const [detail, financialOptions] = await Promise.all([
    personalGoalDetail(ctx, id),
    listGoalOptions(ctx),
  ]);
  if (!detail) notFound();
  return (
    <PersonalGoalDetailView
      today={ctx.todayIso}
      goal={detail.goal}
      financialOptions={financialOptions}
    >
      {detail.financial ? (
        <FinancialGoalLinkCard financial={detail.financial} />
      ) : null}
    </PersonalGoalDetailView>
  );
}

/** Header, the top row, the ring and the steps (§5.17). */
function GoalSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-28 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-48 rounded-chip" />
      </div>
      <Skeleton className="h-14 rounded-2xl" />
      <Skeleton className="mx-auto size-[120px] rounded-full" />
      <Skeleton className="h-64 rounded-2xl" />
    </LoadingRegion>
  );
}

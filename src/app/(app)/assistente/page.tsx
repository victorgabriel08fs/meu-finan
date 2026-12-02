import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InsetList, InsetListItem } from "@/components/app/inset-list";
import { PageHeader } from "@/components/app/page-header";
import { MoodSpendingCard } from "@/components/assistant/mood-spending-card";
import { MoodTodayCard } from "@/components/assistant/mood-today-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { getMoodEntry, moodSpendingInsight } from "@/server/domain/mood";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Assistente" };

/**
 * Assistente (doc 02 §6.21), early access behind assistente_pessoal: today's
 * mood, how it moves spending and the way to the history. With the flag off
 * the page does not exist.
 */
export default function AssistentePage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<AssistantSkeleton />}>
        <Assistant />
      </Suspense>
    </div>
  );
}

async function Assistant() {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const ctx = await getUserContext(user.id);
  const [today, insight] = await Promise.all([
    getMoodEntry(ctx, ctx.todayIso),
    moodSpendingInsight(ctx),
  ]);
  return (
    <>
      <PageHeader title="Assistente" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <MoodTodayCard day={ctx.todayIso} entry={today} />
        <MoodSpendingCard insight={insight} />
      </div>
      <InsetList>
        <InsetListItem
          icon={<CalendarDays />}
          label="Histórico do humor"
          description="Últimos 30 dias"
          href="/assistente/humor"
        />
      </InsetList>
    </>
  );
}

/** Header, today's card, the spending card and the history row (§5.17). */
function AssistantSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <Skeleton className="mt-13 h-8.5 w-44 rounded-chip" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Skeleton className="h-62 rounded-card" />
        <Skeleton className="h-24 rounded-card" />
      </div>
      <Skeleton className="h-16 rounded-2xl" />
    </LoadingRegion>
  );
}

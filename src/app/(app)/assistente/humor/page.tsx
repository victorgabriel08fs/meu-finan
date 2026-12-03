import { Smile } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { SectionHeader } from "@/components/app/section-header";
import { MoodHistory } from "@/components/assistant/mood-history";
import { MoodSpendingCard } from "@/components/assistant/mood-spending-card";
import { PatternsCard } from "@/components/assistant/patterns-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { moodHistory, moodSpendingInsight } from "@/server/domain/mood";
import { moodPatternsOf } from "@/server/domain/mood-patterns";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Humor" };

/**
 * Humor (doc 02 §6.21): spending per mood over 90 days, the patterns of the
 * mood with money and the last 30 days, each one editable. Behind
 * assistente_pessoal.
 */
export default function HumorPage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<HumorSkeleton />}>
        <Humor />
      </Suspense>
    </div>
  );
}

async function Humor() {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const ctx = await getUserContext(user.id);
  const [days, insight, patterns] = await Promise.all([
    moodHistory(ctx),
    moodSpendingInsight(ctx),
    moodPatternsOf(ctx),
  ]);
  const recorded = insight.levels.some((row) => row.days > 0);
  return (
    <>
      <PageHeader
        title="Humor"
        back={{ href: "/assistente", label: "Assistente" }}
      />
      {recorded ? (
        <MoodSpendingCard insight={insight} full />
      ) : (
        <EmptyState
          className="rounded-2xl bg-surface shadow-card"
          icon={<Smile />}
          title="Como você tem se sentido?"
          description="Registre o humor todo dia. Com alguns dias, mostramos se ele mexe nos seus gastos."
        />
      )}
      {recorded ? (
        <section id="padroes" className="scroll-mt-16">
          <PatternsCard patterns={patterns.patterns} full />
        </section>
      ) : null}
      <section aria-labelledby="humor-dias">
        <SectionHeader id="humor-dias" title="Últimos 30 dias" />
        <MoodHistory days={days} labelledBy="humor-dias" />
      </section>
    </>
  );
}

/** Header, the spending card and the first days (§5.17). */
function HumorSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-28 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-32 rounded-chip" />
      </div>
      <Skeleton className="h-96 rounded-card" />
      <Skeleton className="h-48 rounded-card" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-32 rounded-badge" />
        <Skeleton className="h-90 rounded-2xl" />
      </div>
    </LoadingRegion>
  );
}

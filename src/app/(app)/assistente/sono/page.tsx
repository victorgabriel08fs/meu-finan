import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { SectionHeader } from "@/components/app/section-header";
import { SleepGlance } from "@/components/assistant/sleep-glance";
import { SleepHistory } from "@/components/assistant/sleep-history";
import { SleepPatternsCard } from "@/components/assistant/sleep-patterns-card";
import { SleepTodayCard } from "@/components/assistant/sleep-today-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { requireAssistant } from "@/server/assistant-gate";
import { getUserContext } from "@/server/domain/context";
import {
  getSleepEntry,
  lastSleepMinutes,
  sleepGlance,
  sleepHistory,
} from "@/server/domain/sleep";
import { sleepPatternsOf } from "@/server/domain/sleep-patterns";

// Static: the title reaches the browser's history and third-party analytics.
export const metadata: Metadata = { title: "Sono e energia" };

/**
 * Sono e energia of the Assistente (behind assistente_pessoal and its
 * consent): today's night, the last 7 days, the patterns with the mood and
 * the spending over 90 days and the last 30 days, each one editable.
 */
export default function SonoPage() {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<SleepSkeleton />}>
        <Sleep />
      </Suspense>
    </div>
  );
}

async function Sleep() {
  const user = await requireAssistant();
  const ctx = await getUserContext(user.id);
  const [today, defaultMinutes, glance, patterns, days] = await Promise.all([
    getSleepEntry(ctx, ctx.todayIso),
    lastSleepMinutes(ctx),
    sleepGlance(ctx),
    sleepPatternsOf(ctx),
    sleepHistory(ctx),
  ]);
  return (
    <>
      <PageHeader
        title="Sono e energia"
        back={{ href: "/assistente/humor", label: "Humor" }}
      />
      <SleepTodayCard
        day={ctx.todayIso}
        entry={today}
        defaultMinutes={defaultMinutes}
      />
      {glance.recorded > 0 ? (
        <section aria-labelledby="sono-semana" className="mt-3">
          <SectionHeader id="sono-semana" title="Últimos 7 dias" />
          <SleepGlance glance={glance} />
        </section>
      ) : null}
      {patterns.nights > 0 ? (
        <SleepPatternsCard patterns={patterns.patterns} />
      ) : null}
      <section aria-labelledby="sono-dias" className="mt-3">
        <SectionHeader id="sono-dias" title="Últimos 30 dias" />
        <SleepHistory
          days={days}
          labelledBy="sono-dias"
          defaultMinutes={defaultMinutes}
        />
      </section>
    </>
  );
}

/** Header, the form, the tiles and the first days (§5.17). */
function SleepSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-4">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-20 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-48 rounded-chip" />
      </div>
      <Skeleton className="h-80 rounded-card" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-90 rounded-2xl" />
    </LoadingRegion>
  );
}

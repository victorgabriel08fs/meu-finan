import { CalendarDays, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InsetList, InsetListItem } from "@/components/app/inset-list";
import { PageHeader } from "@/components/app/page-header";
import { HabitsTodayCard } from "@/components/assistant/habits-today-card";
import { MoodSpendingCard } from "@/components/assistant/mood-spending-card";
import { MoodTodayCard } from "@/components/assistant/mood-today-card";
import { PatternsCard } from "@/components/assistant/patterns-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { pickHabitMoodHighlight } from "@/lib/habits/mood-cross";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import {
  habitMoodEntries,
  habitsDueToday,
  habitsOverview,
  habitsWithMood,
} from "@/server/domain/habits";
import { getMoodEntry, moodSpendingInsight } from "@/server/domain/mood";
import { moodPatternsOf } from "@/server/domain/mood-patterns";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Assistente" };

/**
 * Assistente (doc 02 §6.21), early access behind assistente_pessoal: today's
 * mood and habits, the patterns of the mood with money (or, while there is
 * none, how it moves spending) and the way to the habits and the history.
 * With the flag off the page does not exist.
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
  const [today, insight, overview, moods, patterns] = await Promise.all([
    getMoodEntry(ctx, ctx.todayIso),
    moodSpendingInsight(ctx),
    habitsOverview(ctx),
    habitMoodEntries(ctx),
    moodPatternsOf(ctx),
  ]);
  const due = habitsDueToday(overview.active);
  const highlight = pickHabitMoodHighlight(
    habitsWithMood(ctx, overview.active, moods),
  );
  return (
    <>
      <PageHeader title="Assistente" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <MoodTodayCard day={ctx.todayIso} entry={today} />
        <HabitsTodayCard
          today={ctx.todayIso}
          habits={due.habits}
          total={overview.active.length}
          highlight={
            highlight
              ? {
                  habitId: highlight.habit.id,
                  name: highlight.habit.name,
                  mood: highlight.mood,
                }
              : null
          }
        />
        {patterns.patterns.length > 0 ? (
          <PatternsCard patterns={patterns.patterns} limit={3} />
        ) : (
          <MoodSpendingCard insight={insight} />
        )}
      </div>
      <InsetList>
        <InsetListItem
          icon={<ListChecks />}
          label="Hábitos"
          description="Sequências e a semana"
          href="/assistente/habitos"
        />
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

/** Header, today's cards, the patterns and the two rows (§5.17). */
function AssistantSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <Skeleton className="mt-13 h-8.5 w-44 rounded-chip" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Skeleton className="h-62 rounded-card" />
        <Skeleton className="h-48 rounded-card" />
        <Skeleton className="h-24 rounded-card" />
      </div>
      <Skeleton className="h-32 rounded-2xl" />
    </LoadingRegion>
  );
}

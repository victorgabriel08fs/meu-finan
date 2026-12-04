import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HabitsTodayCard } from "@/components/assistant/habits-today-card";
import { JournalHubCard } from "@/components/assistant/journal-hub-card";
import { MoodSpendingCard } from "@/components/assistant/mood-spending-card";
import { MoodTodayCard } from "@/components/assistant/mood-today-card";
import { NextStepsCard } from "@/components/assistant/next-steps-card";
import { PatternsCard } from "@/components/assistant/patterns-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { pickHabitMoodHighlight } from "@/lib/habits/mood-cross";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { listGoalOptions } from "@/server/domain/goals";
import {
  habitMoodEntries,
  habitsDueToday,
  habitsOverview,
  habitsWithMood,
} from "@/server/domain/habits";
import { journalHub } from "@/server/domain/journal";
import { getMoodEntry, moodSpendingInsight } from "@/server/domain/mood";
import { moodPatternsOf } from "@/server/domain/mood-patterns";
import { personalGoalsHub } from "@/server/domain/personal-goals";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Assistente" };

/**
 * Assistente (doc 02 §6.21), early access behind assistente_pessoal: today's
 * mood and habits, the next steps of the personal goals, the way into today's page of the
 * Diário (never its text), the patterns of the mood with money (or, while there is
 * none, how it moves spending) and the way to the habits, the goals and
 * the history (the tabs above).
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
  const [
    today,
    insight,
    overview,
    moods,
    patterns,
    goalsHub,
    financialOptions,
    journal,
  ] = await Promise.all([
    getMoodEntry(ctx, ctx.todayIso),
    moodSpendingInsight(ctx),
    habitsOverview(ctx),
    habitMoodEntries(ctx),
    moodPatternsOf(ctx),
    personalGoalsHub(ctx),
    listGoalOptions(ctx),
    journalHub(ctx),
  ]);
  const due = habitsDueToday(overview.active);
  const highlight = pickHabitMoodHighlight(
    habitsWithMood(ctx, overview.active, moods),
  );
  return (
    <>
      <h2 className="sr-only">Resumo</h2>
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
        <NextStepsCard
          today={ctx.todayIso}
          goals={goalsHub.goals}
          activeCount={goalsHub.activeCount}
          doneCount={goalsHub.doneCount}
          total={goalsHub.total}
          financialOptions={financialOptions}
        />
        <JournalHubCard today={ctx.todayIso} hub={journal} />
        {patterns.patterns.length > 0 ? (
          <PatternsCard patterns={patterns.patterns} limit={3} />
        ) : (
          <MoodSpendingCard insight={insight} />
        )}
      </div>
    </>
  );
}

/** Today's cards, the next steps and the patterns (§5.17). */
function AssistantSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Skeleton className="h-62 rounded-card" />
        <Skeleton className="h-48 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-40 rounded-card" />
        <Skeleton className="h-24 rounded-card" />
      </div>
    </LoadingRegion>
  );
}

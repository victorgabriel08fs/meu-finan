import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { WeekFocusCurrent } from "@/components/assistant/week-focus-current";
import { WeekFocusNext } from "@/components/assistant/week-focus-next";
import { WeekGoalsCard } from "@/components/assistant/week-goals-card";
import { WeekHabitsCard } from "@/components/assistant/week-habits-card";
import { WeekHighlights } from "@/components/assistant/week-highlights";
import { WeekJournalCard } from "@/components/assistant/week-journal-card";
import { WeekMoodCard } from "@/components/assistant/week-mood-card";
import { WeekSleepCard } from "@/components/assistant/week-sleep-card";
import { WeekSpendingCard } from "@/components/assistant/week-spending-card";
import { WeekStrip } from "@/components/assistant/week-strip";
import { WeekSwitcher } from "@/components/assistant/week-switcher";
import { WeekTransition } from "@/components/assistant/week-transition";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { weekLeftLabel, weekTitle } from "@/lib/weekly-review/labels";
import {
  currentWeekStart,
  resolveWeek,
  shiftWeek,
} from "@/lib/weekly-review/week";
import { requireAssistant } from "@/server/assistant-gate";
import { getUserContext } from "@/server/domain/context";
import { weeklyReview } from "@/server/domain/weekly-review";

// Static: the title reaches the browser's history and third-party analytics.
export const metadata: Metadata = { title: "Revisão da semana" };

/**
 * Weekly review of the Assistente (behind assistente_pessoal): how the week
 * (Monday to Sunday) went, from spending against its share of the budgets to
 * the days of the Diário (never its text), and the focus of the next one.
 * `?semana=` picks another week up to 52 back; an invalid one shows the
 * current week.
 */
export default function SemanaPage({
  searchParams,
}: PageProps<"/assistente/semana">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<WeekSkeleton />}>
        <Week searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Week({
  searchParams,
}: {
  searchParams: PageProps<"/assistente/semana">["searchParams"];
}) {
  const user = await requireAssistant();
  const [{ semana }, ctx] = await Promise.all([
    searchParams,
    getUserContext(user.id),
  ]);
  const start = resolveWeek(semana, ctx.todayIso);
  const review = await weeklyReview(ctx, start);
  const today = ctx.todayIso;
  const left = weekLeftLabel(review.range, today);
  const recent = start >= shiftWeek(currentWeekStart(today), -1);
  const strip = review.range.days.map((day, index) => ({
    day,
    cents: review.spending.byDay[index]?.cents ?? 0,
    mood: review.mood.week.byDay[index] ?? null,
    habitsDone: review.habits.perDay[index]?.done ?? 0,
    habitsScheduled: review.habits.perDay[index]?.scheduled ?? 0,
    wrote: review.journalDays.includes(day),
  }));
  const next = shiftWeek(start, 1);
  return (
    <>
      <PageHeader
        title="Revisão da semana"
        back={{ href: "/assistente", label: "Assistente" }}
      />
      <div className="-mt-2 flex flex-col items-center gap-1">
        <WeekSwitcher start={start} today={today} />
        <p className="text-caption text-fg-2">
          {left
            ? `${weekTitle(start, today)} · ${left}`
            : weekTitle(start, today)}
        </p>
      </div>
      <WeekTransition start={start}>
        <WeekFocusCurrent
          weekStart={start}
          today={today}
          focus={review.focus.current}
          editable={review.focus.currentEditable}
        />
        {review.isEmpty ? (
          <EmptyState
            title="Nada registrado nesta semana."
            description="Humor, sono, hábitos, metas e gastos aparecem aqui conforme você registra."
          />
        ) : (
          <>
            <WeekHighlights highlights={review.highlights} />
            <WeekStrip days={strip} today={today} />
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <WeekSpendingCard
                spending={review.spending}
                phase={review.phase}
                elapsed={review.elapsed}
              />
              <WeekMoodCard
                mood={review.mood.week}
                previous={review.mood.previous}
                phase={review.phase}
              />
              <WeekSleepCard
                sleep={review.sleep.week}
                previous={review.sleep.previous}
                phase={review.phase}
                days={review.range.days}
              />
              <WeekHabitsCard habits={review.habits} />
              <div className="flex flex-col gap-4">
                <WeekGoalsCard
                  goals={review.goals}
                  today={today}
                  timeZone={ctx.timeZone}
                  showDeadlines={review.phase === "current"}
                  celebrate={recent}
                />
                <WeekJournalCard
                  days={review.range.days}
                  written={review.journalDays}
                  today={today}
                />
              </div>
            </div>
          </>
        )}
        <WeekFocusNext
          nextStart={next}
          today={today}
          focus={review.focus.next}
          editable={review.focus.nextEditable}
          suggestions={review.suggestions}
        />
      </WeekTransition>
    </>
  );
}

/** Header, the switcher, the focus, the days and the cards (§5.17). */
function WeekSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-4">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-28 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-56 rounded-chip" />
      </div>
      <Skeleton className="mx-auto h-11 w-60 rounded-chip" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-36 rounded-card" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
      </div>
    </LoadingRegion>
  );
}

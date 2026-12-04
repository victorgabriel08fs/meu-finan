import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { SectionHeader } from "@/components/app/section-header";
import { JournalList } from "@/components/assistant/journal-list";
import { JournalSearch } from "@/components/assistant/journal-search";
import { JournalTodayCard } from "@/components/assistant/journal-today-card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import {
  answeredPrompts,
  journalPreview,
  wordCount,
} from "@/lib/journal/rules";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { getJournalEntry, listJournalEntries } from "@/server/domain/journal";
import { getMoodEntry } from "@/server/domain/mood";
import { isFlagEnabled } from "@/server/flags";

export const metadata: Metadata = { title: "Diário" };

/** Coming back within this long from saving today's page, its card glows. */
const JUST_SAVED_MS = 10_000;

/**
 * Diário (Assistente, behind assistente_pessoal): today's page, the search and
 * the pages before today by month. The text never goes to the title or the
 * URL.
 */
export default function DiarioPage() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<DiarioSkeleton />}>
        <Diario />
      </Suspense>
    </div>
  );
}

async function Diario() {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const ctx = await getUserContext(user.id);
  const [today, list, mood] = await Promise.all([
    getJournalEntry(ctx, ctx.todayIso),
    listJournalEntries(ctx, { before: ctx.todayIso }),
    getMoodEntry(ctx, ctx.todayIso),
  ]);
  const justSaved =
    today !== null && Date.now() - today.updatedAt.getTime() < JUST_SAVED_MS;
  return (
    <>
      <h2 className="sr-only">Diário</h2>
      <JournalTodayCard
        today={ctx.todayIso}
        summary={
          today
            ? {
                words: wordCount(today),
                answered: answeredPrompts(today),
                preview: journalPreview(today),
              }
            : null
        }
        mood={mood?.level ?? null}
        justSaved={justSaved}
      />
      {today === null && list.items.length === 0 ? (
        <EmptyState
          title="Suas páginas aparecem aqui."
          description="Escreva quando quiser: um parágrafo, uma frase ou só uma das perguntas."
        />
      ) : (
        <section aria-labelledby="diario-paginas">
          <SectionHeader id="diario-paginas" title="Páginas" />
          <JournalSearch today={ctx.todayIso}>
            {list.items.length > 0 ? (
              <JournalList
                today={ctx.todayIso}
                items={list.items}
                hasMore={list.hasMore}
              />
            ) : (
              <p className="text-callout text-fg-2">
                As páginas dos outros dias aparecem aqui.
              </p>
            )}
          </JournalSearch>
        </section>
      )}
    </>
  );
}

/** Today's card, the search field and the first rows (§5.17). */
function DiarioSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-7">
      <Skeleton className="h-44 rounded-card" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24 rounded-badge" />
        <Skeleton className="h-13 rounded-control" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
      </div>
    </LoadingRegion>
  );
}

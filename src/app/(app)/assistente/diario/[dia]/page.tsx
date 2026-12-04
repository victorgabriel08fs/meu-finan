import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { JournalDayContext } from "@/components/assistant/journal-day-context";
import { JournalEditor } from "@/components/assistant/journal-editor";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { addDays, iso, parse } from "@/lib/finance/dates";
import { journalDateLabel, journalDayTitle } from "@/lib/journal/labels";
import {
  EMPTY_JOURNAL,
  isJournalPromptId,
  JOURNAL_PAST_LIMIT_DAYS,
} from "@/lib/journal/rules";
import { requireUser } from "@/server/dal";
import { getUserContext } from "@/server/domain/context";
import { getJournalEntry, journalDayContext } from "@/server/domain/journal";
import { isFlagEnabled } from "@/server/flags";

// Static, without even the date: the title reaches the browser's history and
// third-party analytics.
export const metadata: Metadata = { title: "Diário" };

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `YYYY-MM-DD` of a real date, else null. */
function validDay(value: string): string | null {
  try {
    return iso(parse(value));
  } catch {
    return null;
  }
}

/**
 * The Diário's page of a day (Assistente, behind assistente_pessoal): the
 * editor with autosave and, beside it, the day's mood, habits and spending.
 * A day after today, an invalid date or a day over a year back without a
 * page is a 404.
 */
export default function DiarioDiaPage({
  params,
  searchParams,
}: PageProps<"/assistente/diario/[dia]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<EditorSkeleton />}>
        <JournalDay params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function JournalDay({
  params,
  searchParams,
}: {
  params: PageProps<"/assistente/diario/[dia]">["params"];
  searchParams: PageProps<"/assistente/diario/[dia]">["searchParams"];
}) {
  const user = await requireUser();
  if (!(await isFlagEnabled("assistente_pessoal", user.id))) notFound();
  const [{ dia }, { pergunta }] = await Promise.all([params, searchParams]);
  const day = validDay(dia);
  const ctx = await getUserContext(user.id);
  if (!day || day > ctx.todayIso) notFound();
  const [entry, context] = await Promise.all([
    getJournalEntry(ctx, day),
    journalDayContext(ctx, day),
  ]);
  if (!entry && day < iso(addDays(ctx.today, -JOURNAL_PAST_LIMIT_DAYS))) {
    notFound();
  }
  const prompt = isJournalPromptId(pergunta) ? pergunta : null;
  return (
    <>
      <PageHeader
        title={journalDayTitle(day, ctx.todayIso)}
        back={{ href: "/assistente/diario", label: "Diário" }}
      />
      {day >= iso(addDays(ctx.today, -1)) ? (
        // "Hoje" and "Ontem" say no date: a small line gives it.
        <p className="-mt-3 text-callout text-fg-2">
          {capitalize(journalDateLabel(day, ctx.todayIso))}
        </p>
      ) : null}
      <JournalEditor
        key={day}
        day={day}
        today={ctx.todayIso}
        timeZone={ctx.timeZone}
        initial={{
          fields: entry
            ? {
                body: entry.body,
                wentWell: entry.wentWell,
                worried: entry.worried,
                grateful: entry.grateful,
              }
            : EMPTY_JOURNAL,
          revision: entry?.revision ?? 0,
          savedAt: entry?.updatedAt.toISOString() ?? null,
        }}
        openPrompt={prompt}
        context={<JournalDayContext context={context} />}
      />
    </>
  );
}

/** Header, the day's row, the context and the editor (§5.17). */
function EditorSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-4">
      <div className="flex flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex h-13 items-center">
          <Skeleton className="h-6 w-24 rounded-chip" />
        </div>
        <Skeleton className="h-8.5 w-48 rounded-chip" />
      </div>
      <Skeleton className="h-11 w-28 rounded-chip" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-36 rounded-card lg:col-start-2 lg:row-start-1" />
        <Skeleton className="h-112 rounded-card lg:col-start-1 lg:row-start-1" />
      </div>
    </LoadingRegion>
  );
}

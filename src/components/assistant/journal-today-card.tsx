"use client";

import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { promptQuestion, promptShort, wordsLabel } from "@/lib/journal/labels";
import { JOURNAL_PROMPT_IDS, type JournalPromptId } from "@/lib/journal/rules";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood/levels";
import { JOURNAL_PROMPT_ICONS, journalDayHref } from "./journal-prompts-ui";
import { MOOD_ICONS } from "./mood-levels-ui";
import { EASE_STANDARD, ROW_HIGHLIGHT_MS } from "./motion";

export type JournalTodaySummary = {
  words: number;
  answered: JournalPromptId[];
  preview: string;
};

/**
 * Today on the Diário tab: without a page, "Como foi o seu dia?" with the
 * three prompts and "Escrever sobre hoje"; with one, its words, the prompts
 * answered, two lines of it and "Continuar escrevendo". Coming back from a
 * page saved moments ago, the card glows once.
 */
export function JournalTodayCard({
  today,
  summary,
  mood,
  justSaved,
}: {
  today: string;
  summary: JournalTodaySummary | null;
  mood: MoodLevel | null;
  /** The page of today was saved less than 10s ago. */
  justSaved: boolean;
}) {
  const titleId = useId();
  const reduce = useReducedMotion() === true;
  const MoodIcon = mood ? MOOD_ICONS[mood] : null;
  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="relative flex flex-col gap-4 overflow-hidden"
    >
      {justSaved ? (
        <m.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-primary-soft"
          initial={{ opacity: 0.9 }}
          animate={{ opacity: 0 }}
          transition={{
            duration: ROW_HIGHLIGHT_MS / 1000,
            ease: EASE_STANDARD,
            delay: reduce ? 0.3 : 0,
          }}
        />
      ) : null}
      {summary ? (
        <>
          <div className="relative flex flex-col gap-1">
            <h2 id={titleId} className="text-headline text-fg">
              Hoje
            </h2>
            <p className="text-caption text-fg-2">
              {wordsLabel(summary.words)}
            </p>
          </div>
          {summary.answered.length > 0 ? (
            <ul
              aria-label="Perguntas respondidas"
              className="relative flex flex-wrap gap-2"
            >
              {summary.answered.map((id) => {
                const Icon = JOURNAL_PROMPT_ICONS[id];
                return (
                  <li
                    key={id}
                    className="flex items-center gap-1.5 rounded-chip bg-surface-2 px-2.5 py-1 text-caption text-fg-2"
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {promptShort(id)}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {summary.preview ? (
            <p className="relative line-clamp-2 text-callout break-words text-fg-2">
              {summary.preview}
            </p>
          ) : null}
          <Button asChild variant="secondary" className="relative self-start">
            <Link href={journalDayHref(today)}>Continuar escrevendo</Link>
          </Button>
        </>
      ) : (
        <>
          <div className="relative flex flex-col gap-1">
            <h2 id={titleId} className="text-headline text-fg">
              Como foi o seu dia?
            </h2>
            {mood && MoodIcon ? (
              <p className="flex items-center gap-1.5 text-caption text-fg-2">
                <MoodIcon aria-hidden="true" className="size-4 shrink-0" />
                Você está {MOOD_LABELS[mood].toLowerCase()} hoje.
              </p>
            ) : null}
          </div>
          <ul className="relative flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {JOURNAL_PROMPT_IDS.map((id) => {
              const Icon = JOURNAL_PROMPT_ICONS[id];
              return (
                <li key={id} className="flex">
                  <Link
                    href={journalDayHref(today, id)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-chip bg-surface-2 px-3 py-2 text-callout text-fg transition-colors hover:bg-surface-3"
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-fg-2"
                    />
                    {promptQuestion(id, true)}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Button asChild className="relative self-start">
            <Link href={journalDayHref(today)}>Escrever sobre hoje</Link>
          </Button>
        </>
      )}
    </Card>
  );
}

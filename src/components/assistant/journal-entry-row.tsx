"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { journalDayTitle, promptShort } from "@/lib/journal/labels";
import type { JournalPromptId } from "@/lib/journal/rules";
import type { JournalSnippetField, Range } from "@/lib/journal/search";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood/levels";
import { JOURNAL_PROMPT_ICONS, journalDayHref } from "./journal-prompts-ui";
import { MOOD_ICONS } from "./mood-levels-ui";
import { MARK_FADE_DELAY_MS, MARK_FADE_MS } from "./motion";

export type JournalRowExcerpt =
  | { kind: "preview"; text: string }
  | {
      kind: "snippet";
      field: JournalSnippetField;
      text: string;
      ranges: Range[];
      cutStart: boolean;
      cutEnd: boolean;
    };

/**
 * A page in the list or in the search results: the day, the mood of the day,
 * two lines of the text (with the search terms highlighted) and the prompts
 * answered. The whole row is the link to the editor.
 */
export function JournalEntryRow({
  day,
  today,
  mood,
  excerpt,
  answered = [],
}: {
  day: string;
  today: string;
  mood: MoodLevel | null;
  excerpt: JournalRowExcerpt;
  answered?: readonly JournalPromptId[];
}) {
  const MoodIcon = mood ? MOOD_ICONS[mood] : null;
  return (
    <Link
      href={journalDayHref(day)}
      className="flex min-h-11 items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-card transition-colors hover:bg-surface-2"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-callout font-semibold text-fg">
            {journalDayTitle(day, today)}
          </span>
          {MoodIcon && mood ? (
            <MoodIcon
              role="img"
              aria-label={MOOD_LABELS[mood]}
              className="size-4 shrink-0 text-fg-2"
            />
          ) : null}
          {answered.length > 0 ? (
            <span className="flex items-center gap-1 text-fg-3">
              {answered.map((id) => {
                const Icon = JOURNAL_PROMPT_ICONS[id];
                return <Icon key={id} aria-hidden="true" className="size-4" />;
              })}
              <span className="sr-only">
                Respondeu: {answered.map(promptShort).join(", ")}
              </span>
            </span>
          ) : null}
        </div>
        {excerpt.kind === "snippet" && excerpt.field !== "body" ? (
          <span className="text-caption text-fg-3">
            Em “{promptShort(excerpt.field)}”
          </span>
        ) : null}
        {excerpt.text ? (
          <p className="line-clamp-2 text-callout break-words text-fg-2">
            {excerpt.kind === "snippet" ? (
              <Highlighted {...excerpt} />
            ) : (
              excerpt.text
            )}
          </p>
        ) : null}
      </div>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-fg-3" />
    </Link>
  );
}

function Highlighted({
  text,
  ranges,
  cutStart,
  cutEnd,
}: {
  text: string;
  ranges: Range[];
  cutStart: boolean;
  cutEnd: boolean;
}) {
  const reduce = useReducedMotion() === true;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark
        key={start}
        className="relative rounded-[3px] bg-transparent text-on-primary-soft"
      >
        <m.span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-0.5 inset-y-0 rounded-[3px] bg-primary-soft"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: MARK_FADE_MS / 1000,
            delay: MARK_FADE_DELAY_MS / 1000,
          }}
        />
        <span className="relative">{text.slice(start, end)}</span>
      </mark>,
    );
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return (
    <>
      {cutStart ? "…" : null}
      {parts}
      {cutEnd ? "…" : null}
    </>
  );
}

"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { promptQuestion, wordsLabel } from "@/lib/journal/labels";
import { promptOfDay } from "@/lib/journal/rules";
import type { JournalHub } from "@/server/domain/journal";
import { JOURNAL_PROMPT_ICONS, journalDayHref } from "./journal-prompts-ui";
import {
  CHECK_DRAW_MS,
  EASE_ENTER,
  INSIGHT_ENTER_MS,
  INSIGHT_RISE_PX,
  REDUCED_FADE_MS,
} from "./motion";

/**
 * "Diário" on the Resumo: the way into today's page, with the prompt of the
 * day. Never any text of a page (this screen opens in front of others): only
 * whether today was written and how many words.
 */
export function JournalHubCard({
  today,
  hub,
}: {
  today: string;
  hub: JournalHub;
}) {
  const titleId = useId();
  const reduce = useReducedMotion() === true;
  const prompt = promptOfDay(today);
  const Icon = JOURNAL_PROMPT_ICONS[prompt];
  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id={titleId} className="text-headline text-fg">
          Diário
        </h2>
        <Link
          href="/assistente/diario"
          className="-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-full px-2 text-callout font-semibold text-primary"
        >
          Ver páginas
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {hub.today ? (
        <>
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5 shrink-0 text-primary"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <m.path
                d="M5 12.5l4.5 4.5L19 7.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: (reduce ? 0 : CHECK_DRAW_MS) / 1000,
                  ease: EASE_ENTER,
                }}
              />
            </svg>
            <div className="flex min-w-0 flex-col">
              <p className="text-body text-fg">Você escreveu hoje</p>
              <p className="text-caption text-fg-2">
                {wordsLabel(hub.today.words)}
              </p>
            </div>
          </div>
          <Button asChild variant="secondary" className="self-start">
            <Link href={journalDayHref(today)}>Continuar escrevendo</Link>
          </Button>
        </>
      ) : (
        <>
          <m.div
            initial={{ opacity: 0, y: INSIGHT_RISE_PX }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduce
                ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
                : { duration: INSIGHT_ENTER_MS / 1000, ease: EASE_ENTER }
            }
          >
            <Link
              href={journalDayHref(today, prompt)}
              className="-mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 py-1 text-headline text-fg transition-colors hover:bg-surface-2"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0 text-fg-2" />
              {promptQuestion(prompt, true)}
            </Link>
          </m.div>
          <Button asChild variant="secondary" className="self-start">
            <Link href={journalDayHref(today)}>Escrever sobre hoje</Link>
          </Button>
        </>
      )}
    </Card>
  );
}

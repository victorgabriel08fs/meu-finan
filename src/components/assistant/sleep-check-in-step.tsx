"use client";

import { Moon } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { type FormEvent, useEffect, useId, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ENERGY_LABELS, formatSleepDuration } from "@/lib/sleep/rules";
import { saveSleepAction } from "@/server/actions/sleep";
import type { SleepEntry } from "@/server/domain/sleep";
import { CheckInThanks } from "./check-in-thanks";
import { EASE_EXIT, REDUCED_FADE_MS } from "./motion";
import {
  SleepFields,
  SleepMissingHint,
  sleepErrorOf,
  sleepMissing,
  useSleepDraft,
} from "./sleep-form";

/**
 * "Como foi a noite?" of the Início's check-in: the hours (from the last
 * night recorded, or 7h), the quality and the energy, then "Salvar"; the
 * form fades and the thanks take its place in the same cell.
 */
export function SleepCheckInStep({
  day,
  questionId,
  defaultMinutes,
  saved,
  focusOnMount = false,
  onSaved,
  reduce,
}: {
  day: string;
  questionId: string;
  defaultMinutes: number;
  saved: SleepEntry | null;
  /** Coming after the mood: the title takes the focus. */
  focusOnMount?: boolean;
  onSaved: (entry: SleepEntry) => void;
  reduce: boolean;
}) {
  const draft = useSleepDraft(null, defaultMinutes);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const hintId = useId();
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on mount.
  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus({ preventScroll: true });
  }, []);
  const save = useAction(saveSleepAction, {
    onSuccess: ({ data }) => {
      if (data) onSaved(data);
      toast("Sono de hoje salvo.");
    },
    onError: ({ error }) => toast(sleepErrorOf(error)),
  });
  const fade = { duration: REDUCED_FADE_MS / 1000 };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.quality === null || draft.energy === null || saved) return;
    save.execute({
      day,
      minutes: draft.minutes,
      quality: draft.quality,
      energy: draft.energy,
    });
  }

  return (
    <div className="grid [grid-template-areas:'stack']">
      <m.form
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-3 [grid-area:stack]"
        animate={{ opacity: saved === null ? 1 : 0 }}
        transition={reduce ? fade : { duration: 0.16, ease: EASE_EXIT }}
        aria-hidden={saved !== null || undefined}
        inert={saved !== null || undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2
            ref={titleRef}
            id={questionId}
            tabIndex={-1}
            className="text-headline text-fg outline-none"
          >
            Como foi a noite?
          </h2>
          <Link
            href="/assistente/sono"
            className="-mr-1 inline-flex min-h-11 items-center rounded-control px-1 text-callout font-semibold text-primary"
          >
            Sono
          </Link>
        </div>
        <SleepFields draft={draft} compact disabled={save.isPending} />
        <SleepMissingHint id={hintId} draft={draft} className="sm:self-end" />
        <Button
          type="submit"
          className="w-full sm:w-auto sm:min-w-32 sm:self-end"
          aria-describedby={sleepMissing(draft) ? hintId : undefined}
          disabled={!draft.complete}
          loading={save.isPending}
        >
          Salvar
        </Button>
      </m.form>
      {saved !== null ? (
        <CheckInThanks
          icon={<Moon className="size-8" strokeWidth={1.75} />}
          title={`Anotado: ${formatSleepDuration(saved.minutes)} de sono.`}
          text={`Energia ${ENERGY_LABELS[saved.energy].toLowerCase()}.`}
          reduce={reduce}
        />
      ) : null}
    </div>
  );
}

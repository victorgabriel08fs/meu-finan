"use client";

import { useAction } from "next-safe-action/hooks";
import { type FormEvent, useId } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { saveSleepAction } from "@/server/actions/sleep";
import type { SleepEntry } from "@/server/domain/sleep";
import {
  SleepFields,
  SleepMissingHint,
  sleepErrorOf,
  sleepMissing,
  useSleepDraft,
} from "./sleep-form";
import { SaveLabel } from "./sleep-save-label";

/** "Como foi a noite?" on /assistente/sono: hours, quality, energy, Salvar. */
export function SleepTodayCard({
  day,
  entry,
  defaultMinutes,
}: {
  day: string;
  entry: SleepEntry | null;
  defaultMinutes: number;
}) {
  const draft = useSleepDraft(entry, defaultMinutes);
  const hintId = useId();
  const save = useAction(saveSleepAction, {
    onSuccess: () => toast("Sono de hoje salvo."),
    onError: ({ error }) => toast(sleepErrorOf(error)),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.quality === null || draft.energy === null || draft.unchanged) {
      return;
    }
    save.execute({
      day,
      minutes: draft.minutes,
      quality: draft.quality,
      energy: draft.energy,
    });
  }

  return (
    <Card asChild>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <SleepFields question="Como foi a noite?" draft={draft} />
        <SleepMissingHint id={hintId} draft={draft} className="sm:self-end" />
        <Button
          type="submit"
          className="w-full sm:w-auto sm:min-w-32 sm:self-end"
          aria-describedby={sleepMissing(draft) ? hintId : undefined}
          disabled={!draft.complete || draft.unchanged}
          loading={save.isPending}
        >
          <SaveLabel saved={draft.unchanged} />
        </Button>
      </form>
    </Card>
  );
}

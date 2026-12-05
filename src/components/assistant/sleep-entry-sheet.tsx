"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { type FormEvent, useEffect, useId } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SheetContent } from "@/components/ui/sheet";
import { toastWithUndo } from "@/components/ui/toast";
import { deleteSleepAction, saveSleepAction } from "@/server/actions/sleep";
import type { SleepEntry } from "@/server/domain/sleep";
import {
  SLEEP_NETWORK_ERROR,
  SleepFields,
  SleepMissingHint,
  sleepErrorOf,
  sleepMissing,
  useSleepDraft,
} from "./sleep-form";

/** "Sono e energia" of a day: hours, quality, energy; with an entry, "Apagar registro". */
export function SleepEntrySheet({
  day,
  dayLabel,
  entry,
  defaultMinutes,
  onDone,
  onSaved,
  savedToast = "Sono salvo.",
}: {
  day: string;
  /** "Hoje", "Ontem" or "ter, 1/dez". */
  dayLabel: string;
  entry: SleepEntry | null;
  /** Where the hours start without an entry. */
  defaultMinutes: number;
  onDone: () => void;
  /** After a save or an undone delete: the list highlights the day. */
  onSaved?: (day: string) => void;
  savedToast?: string;
}) {
  const formId = useId();
  const hintId = useId();
  const draft = useSleepDraft(entry, defaultMinutes);
  // An earlier toast would cover the sheet's actions.
  useEffect(() => {
    toast.dismiss();
  }, []);

  const save = useAction(saveSleepAction, {
    onSuccess: () => {
      toast(savedToast);
      onSaved?.(day);
      onDone();
    },
    onError: ({ error }) => toast(sleepErrorOf(error)),
  });
  const remove = useAction(deleteSleepAction, {
    onError: ({ error }) => toast(error.serverError ?? SLEEP_NETWORK_ERROR),
  });
  const undo = useAction(saveSleepAction, {
    onSuccess: () => onSaved?.(day),
    onError: ({ error }) => toast(error.serverError ?? SLEEP_NETWORK_ERROR),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.quality === null || draft.energy === null) return;
    if (draft.unchanged) {
      onDone();
      return;
    }
    save.execute({
      day,
      minutes: draft.minutes,
      quality: draft.quality,
      energy: draft.energy,
    });
  }

  async function deleteEntry() {
    const result = await remove.executeAsync({ day });
    if (result?.serverError || result?.validationErrors) return;
    onDone();
    const deleted = result?.data;
    if (!deleted) return;
    toastWithUndo("Registro de sono apagado.", () =>
      undo.execute({
        day: deleted.day,
        minutes: deleted.minutes,
        quality: deleted.quality,
        energy: deleted.energy,
      }),
    );
  }

  return (
    <SheetContent
      flowFooter
      title="Sono e energia"
      description={`${dayLabel} · a noite que terminou neste dia`}
      footer={
        <div className="flex flex-col gap-2">
          <SleepMissingHint id={hintId} draft={draft} className="text-center" />
          <Button
            type="submit"
            form={formId}
            size="lg"
            className="w-full"
            aria-describedby={sleepMissing(draft) ? hintId : undefined}
            disabled={!draft.complete}
            loading={save.isPending}
          >
            Salvar
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4 pb-2"
      >
        <SleepFields draft={draft} />
      </form>
      {entry ? (
        <div className="mt-4 border-t border-border pt-4 pb-2">
          <Button
            variant="ghost"
            size="lg"
            className="w-full justify-start text-danger hover:bg-danger-soft/60 active:bg-danger-soft"
            loading={remove.isPending}
            onClick={() => void deleteEntry()}
          >
            <Trash2 aria-hidden="true" />
            Apagar registro
          </Button>
        </div>
      ) : null}
    </SheetContent>
  );
}

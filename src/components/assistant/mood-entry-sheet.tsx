"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { type FormEvent, useEffect, useId } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SheetContent } from "@/components/ui/sheet";
import { toastWithUndo } from "@/components/ui/toast";
import { deleteMoodAction, saveMoodAction } from "@/server/actions/assistant";
import type { MoodEntry } from "@/server/domain/mood";
import {
  MOOD_NETWORK_ERROR,
  MoodFields,
  moodErrorOf,
  useMoodDraft,
} from "./mood-form";

/** "Humor de {dia}": pick, note, save; with an entry, "Apagar registro". */
export function MoodEntrySheet({
  day,
  dayLabel,
  entry,
  onDone,
  onSaved,
}: {
  day: string;
  /** "Hoje", "Ontem" or "ter, 1/dez". */
  dayLabel: string;
  entry: MoodEntry | null;
  onDone: () => void;
  /** After a save or an undone delete: the list highlights the day. */
  onSaved?: (day: string) => void;
}) {
  const formId = useId();
  const draft = useMoodDraft(entry);
  // An earlier toast would cover the sheet's actions.
  useEffect(() => {
    toast.dismiss();
  }, []);

  const save = useAction(saveMoodAction, {
    onSuccess: () => {
      toast("Humor salvo.");
      onSaved?.(day);
      onDone();
    },
    onError: ({ error }) => {
      const failure = moodErrorOf(error);
      if (failure.field) draft.setError(failure.field);
      else toast(failure.toast);
    },
  });
  const remove = useAction(deleteMoodAction, {
    onError: ({ error }) => toast(error.serverError ?? MOOD_NETWORK_ERROR),
  });
  const undo = useAction(saveMoodAction, {
    onSuccess: () => onSaved?.(day),
    onError: ({ error }) => toast(error.serverError ?? MOOD_NETWORK_ERROR),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.level === null) return;
    if (draft.unchanged) {
      onDone();
      return;
    }
    save.execute({ day, level: draft.level, note: draft.note });
  }

  async function deleteEntry() {
    const result = await remove.executeAsync({ day });
    if (result?.serverError || result?.validationErrors) return;
    onDone();
    const deleted = result?.data;
    if (!deleted) return;
    toastWithUndo("Registro apagado.", () =>
      undo.execute({
        day: deleted.day,
        level: deleted.level,
        note: deleted.note ?? undefined,
      }),
    );
  }

  const lower = dayLabel === "Hoje" || dayLabel === "Ontem";
  return (
    <SheetContent
      flowFooter
      title={`Humor de ${lower ? dayLabel.toLowerCase() : dayLabel}`}
      footer={
        <Button
          type="submit"
          form={formId}
          size="lg"
          className="w-full"
          disabled={draft.level === null}
          loading={save.isPending}
        >
          Salvar
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4 pb-2"
      >
        <MoodFields question="Como você estava?" questionAs="p" draft={draft} />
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

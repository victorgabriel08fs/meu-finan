"use client";

import { Check } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useAction } from "next-safe-action/hooks";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { saveMoodAction } from "@/server/actions/assistant";
import type { MoodEntry } from "@/server/domain/mood";
import { MoodFields, moodErrorOf, useMoodDraft } from "./mood-form";
import { POP_SPRING, REDUCED_FADE_MS } from "./motion";

/** "Como você está hoje?" on the Assistente (doc 02 §6.21). */
export function MoodTodayCard({
  day,
  entry,
}: {
  day: string;
  entry: MoodEntry | null;
}) {
  const reduce = useReducedMotion();
  const draft = useMoodDraft(entry);
  const save = useAction(saveMoodAction, {
    onSuccess: () => toast("Humor de hoje salvo."),
    onError: ({ error }) => {
      const failure = moodErrorOf(error);
      if (failure.field) draft.setError(failure.field);
      else toast(failure.toast);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.level === null || draft.unchanged) return;
    save.execute({ day, level: draft.level, note: draft.note });
  }

  return (
    <Card asChild>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <MoodFields question="Como você está hoje?" draft={draft} />
        <Button
          type="submit"
          className="w-full sm:w-auto sm:min-w-32 sm:self-end"
          disabled={draft.level === null || draft.unchanged}
          loading={save.isPending}
        >
          {/* "Salvar" and "Salvo" crossfade; the check pops in. */}
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={draft.unchanged ? "saved" : "save"}
              className="inline-flex items-center gap-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: REDUCED_FADE_MS / 1000 }}
            >
              {draft.unchanged ? (
                <m.span
                  className="flex"
                  initial={reduce ? false : { scale: 0, rotate: -45 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={POP_SPRING}
                >
                  <Check aria-hidden="true" />
                </m.span>
              ) : null}
              {draft.unchanged ? "Salvo" : "Salvar"}
            </m.span>
          </AnimatePresence>
        </Button>
      </form>
    </Card>
  );
}

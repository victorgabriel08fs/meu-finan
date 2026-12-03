"use client";

import { Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetContent } from "@/components/ui/sheet";
import { toastWithUndo } from "@/components/ui/toast";
import { STEP_EMPTY } from "@/lib/personal-goals/messages";
import {
  normalizeGoalText,
  PERSONAL_GOAL_STEP_MAX,
} from "@/lib/personal-goals/rules";
import {
  addStepAction,
  deleteStepAction,
  renameStepAction,
} from "@/server/actions/personal-goals";
import type { PersonalGoalStep } from "@/server/domain/personal-goals";

/**
 * "Editar etapa": its title; "Excluir etapa" deletes at once, with
 * "Desfazer" bringing it back to the same place.
 */
export function StepSheet({
  step,
  onDone,
  onRestored,
}: {
  step: PersonalGoalStep;
  onDone: () => void;
  /** After "Desfazer": the screen highlights the step again. */
  onRestored?: (id: string) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState(step.title);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<"save" | "delete" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = normalizeGoalText(title);
    if (clean === "") {
      setError(STEP_EMPTY);
      return;
    }
    setPending("save");
    try {
      const failure = actionErrorMessage(
        await renameStepAction({ id: step.id, title: clean }),
      );
      if (failure) {
        setError(failure);
        return;
      }
      onDone();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(null);
    }
  }

  async function remove() {
    setPending("delete");
    try {
      const result = await deleteStepAction({ id: step.id });
      const failure = actionErrorMessage(result);
      if (failure || !result?.data) {
        setError(failure ?? NETWORK_ERROR);
        return;
      }
      const removed = result.data;
      onDone();
      toastWithUndo("Etapa excluída.", () => {
        void addStepAction({
          goalId: removed.goalId,
          title: removed.title,
          position: removed.sortOrder,
        })
          .then((undo) => {
            const undoFailure = actionErrorMessage(undo);
            if (undoFailure) toast(undoFailure);
            else if (undo?.data?.id) onRestored?.(undo.data.id);
          })
          .catch(() => toast(NETWORK_ERROR));
      });
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(null);
    }
  }

  return (
    <SheetContent
      title="Editar etapa"
      footer={
        <>
          <Button
            type="submit"
            form={id}
            size="lg"
            className="w-full"
            loading={pending === "save"}
            disabled={pending !== null}
          >
            Salvar
          </Button>
          <Button
            variant="ghost"
            size="lg"
            className="w-full text-danger hover:bg-danger-soft/60 active:bg-danger-soft"
            loading={pending === "delete"}
            disabled={pending !== null}
            onClick={() => void remove()}
          >
            <Trash2 aria-hidden="true" />
            Excluir etapa
          </Button>
        </>
      }
    >
      <form
        id={id}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-2 pb-2"
      >
        <Label htmlFor={`${id}-title`}>Etapa</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={PERSONAL_GOAL_STEP_MAX}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <FieldError id={`${id}-error`}>{error}</FieldError>
      </form>
    </SheetContent>
  );
}

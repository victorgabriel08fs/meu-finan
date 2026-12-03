"use client";

import { Plus } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { STEP_EMPTY, STEP_LIMIT } from "@/lib/personal-goals/messages";
import {
  normalizeGoalText,
  PERSONAL_GOAL_STEP_MAX,
  PERSONAL_GOAL_STEPS_MAX,
} from "@/lib/personal-goals/rules";
import { cn } from "@/lib/utils";
import { addStepAction } from "@/server/actions/personal-goals";

/**
 * "Nova etapa" at the end of the steps: Enter adds it, the field empties and
 * keeps the focus for the next one. At the limit the field is disabled with
 * a note.
 */
export function StepAddForm({
  goalId,
  count,
  onAdded,
}: {
  goalId: string;
  /** Steps the goal has now. */
  count: number;
  onAdded: (id: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const full = count >= PERSONAL_GOAL_STEPS_MAX;
  const near = title.length >= PERSONAL_GOAL_STEP_MAX - 10;
  const atMax = title.length >= PERSONAL_GOAL_STEP_MAX;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const clean = normalizeGoalText(title);
    if (clean === "") {
      setError(STEP_EMPTY);
      input.current?.focus();
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const result = await addStepAction({ goalId, title: clean });
      const failure = actionErrorMessage(result);
      if (failure) {
        setError(failure);
        return;
      }
      setTitle("");
      if (result?.data?.id) onAdded(result.data.id);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
      input.current?.focus();
    }
  }

  if (full) {
    return <p className="px-1 text-caption text-fg-2">{STEP_LIMIT}</p>;
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1">
      <label htmlFor={`${id}-title`} className="sr-only">
        Nova etapa
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          ref={input}
          id={`${id}-title`}
          value={title}
          maxLength={PERSONAL_GOAL_STEP_MAX}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Nova etapa"
          className="flex-[1_1_12rem]"
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            cn(error && `${id}-error`, near && `${id}-count`) || undefined
          }
        />
        <Button
          type="submit"
          variant="secondary"
          className="max-w-full shrink"
          loading={pending}
        >
          <Plus aria-hidden="true" />
          Adicionar
        </Button>
      </div>
      <FieldError id={`${id}-error`}>{error}</FieldError>
      {near ? (
        <p
          id={`${id}-count`}
          className={cn(
            "text-caption tabular-nums",
            atMax ? "font-semibold text-warning" : "text-fg-3",
          )}
        >
          {atMax
            ? `Limite de ${PERSONAL_GOAL_STEP_MAX} caracteres.`
            : `${title.length} de ${PERSONAL_GOAL_STEP_MAX} caracteres`}
        </p>
      ) : null}
    </form>
  );
}

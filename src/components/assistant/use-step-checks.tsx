"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { setStepDoneAction } from "@/server/actions/personal-goals";
import type {
  PersonalGoal,
  PersonalGoalStep,
} from "@/server/domain/personal-goals";

type Change = { id: string; done: boolean };

type StepChecks = {
  /** The goal's steps with the changes on the way applied. */
  stepsOf: (goal: Pick<PersonalGoal, "steps">) => PersonalGoalStep[];
  isBusy: (stepId: string) => boolean;
  setDone: (
    goal: Pick<PersonalGoal, "steps">,
    step: PersonalGoalStep,
    done: boolean,
  ) => void;
  /** Says something in the screen's live region (e.g. "Meta concluída."). */
  announce: (message: string) => void;
};

const Context = createContext<StepChecks | null>(null);

/**
 * Marks of the steps on one screen: each change shows at once
 * (useOptimistic) and is undone by itself when the server refuses it, with a
 * toast; the server's refresh brings the truth. A tap on a step still on the
 * way is ignored. One status region (polite) per screen says what changed (no
 * toast on success). Nothing is kept on the device.
 */
export function StepChecksProvider({ children }: { children: ReactNode }) {
  const [, startTransition] = useTransition();
  const [overrides, apply] = useOptimistic(
    new Map<string, boolean>(),
    (current: Map<string, boolean>, change: Change) =>
      new Map(current).set(change.id, change.done),
  );
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const [message, setMessage] = useState("");

  const stepsOf = useCallback(
    (goal: Pick<PersonalGoal, "steps">) =>
      goal.steps.map((step) => {
        const done = overrides.get(step.id);
        return done === undefined || done === step.done
          ? step
          : { ...step, done };
      }),
    [overrides],
  );

  const setDone = useCallback(
    (
      goal: Pick<PersonalGoal, "steps">,
      step: PersonalGoalStep,
      done: boolean,
    ) => {
      if (busyRef.current.has(step.id)) return;
      busyRef.current.add(step.id);
      setBusy(new Set(busyRef.current));
      // Announced at once, with the count as it will be.
      const after = stepsOf(goal).map((each) =>
        each.id === step.id ? { ...each, done } : each,
      );
      const count = after.filter((each) => each.done).length;
      setMessage(
        !done
          ? `Etapa desmarcada: ${step.title}.`
          : count === after.length
            ? "Todas as etapas feitas. Você pode concluir a meta."
            : `Etapa feita: ${step.title}. ${count} de ${after.length}.`,
      );
      startTransition(async () => {
        apply({ id: step.id, done });
        let failure: string | null;
        try {
          failure = actionErrorMessage(
            await setStepDoneAction({ id: step.id, done }),
          );
        } catch {
          failure = NETWORK_ERROR;
        }
        busyRef.current.delete(step.id);
        setBusy(new Set(busyRef.current));
        if (failure) {
          toast(failure);
          setMessage("");
        }
      });
    },
    [apply, stepsOf],
  );

  const value = useMemo<StepChecks>(
    () => ({
      stepsOf,
      isBusy: (stepId) => busy.has(stepId),
      setDone,
      announce: setMessage,
    }),
    [stepsOf, busy, setDone],
  );

  return (
    <Context value={value}>
      {children}
      <output className="sr-only">{message}</output>
    </Context>
  );
}

export function useStepChecks(): StepChecks {
  const value = useContext(Context);
  if (!value) throw new Error("useStepChecks needs a StepChecksProvider");
  return value;
}

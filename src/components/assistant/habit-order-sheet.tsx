"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SheetContent } from "@/components/ui/sheet";
import { toastWithUndo } from "@/components/ui/toast";
import {
  canMoveHabit,
  type MoveDirection,
  moveHabit,
} from "@/lib/habits/order";
import { cn } from "@/lib/utils";
import { reorderHabitsAction } from "@/server/actions/habits";
import type { Habit } from "@/server/domain/habits";
import { HabitIcon } from "./habit-icon";
import { SELECTION_SPRING } from "./motion";

async function persist(ids: string[]): Promise<string | null> {
  try {
    return actionErrorMessage(await reorderHabitsAction({ ids }));
  } catch {
    return NETWORK_ERROR;
  }
}

/**
 * "Ordem dos hábitos": "Subir" / "Descer" on each habit (no dragging:
 * buttons work by touch, keyboard and screen reader alike). The moved row
 * slides into place (no movement with reduced motion). Saved with
 * "Desfazer".
 */
export function HabitOrderSheet({
  habits,
  onDone,
}: {
  habits: readonly Habit[];
  onDone: () => void;
}) {
  const ids = useId();
  const reduce = useReducedMotion() === true;
  const initial = habits.map((habit) => habit.id);
  const [draft, setDraft] = useState<string[]>(initial);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [lastMoved, setLastMoved] = useState<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!refocus.current) return;
    buttons.current.get(refocus.current)?.focus();
    refocus.current = null;
  });
  const byId = new Map(habits.map((habit) => [habit.id, habit]));

  function move(id: string, direction: MoveDirection) {
    if (!canMoveHabit(draft, id, direction)) return;
    const next = moveHabit(draft, id, direction);
    refocus.current = `${id}:${direction}`;
    setLastMoved(id);
    setDraft(next);
    setStatus(
      `${byId.get(id)?.name ?? ""}: ${next.indexOf(id) + 1} de ${next.length}.`,
    );
  }

  async function save() {
    setSaving(true);
    setError(undefined);
    const failure = await persist(draft);
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    onDone();
    toastWithUndo("Ordem salva.", () => {
      void persist(initial).then((undoFailure) => {
        if (undoFailure) toast(undoFailure);
      });
    });
  }

  return (
    <SheetContent
      flowFooter
      title="Ordem dos hábitos"
      description="Vale na lista, no Assistente e no Início."
      footer={
        <Button
          size="lg"
          className="w-full"
          aria-busy={saving || undefined}
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? "Salvando…" : "Salvar ordem"}
        </Button>
      }
    >
      <ol className="overflow-hidden rounded-2xl border border-border">
        {draft.map((id, index) => {
          const habit = byId.get(id);
          if (!habit) return null;
          return (
            <m.li
              key={id}
              layout={reduce ? false : "position"}
              transition={SELECTION_SPRING}
              className={cn(
                "relative flex items-center gap-3 bg-surface py-1 pr-1 pl-3",
                id === lastMoved && "z-10",
                index > 0 && "border-t border-border",
              )}
            >
              <HabitIcon icon={habit.icon} color={habit.color} />
              <span className="min-w-0 flex-1 py-2 text-body font-semibold text-pretty break-words text-fg">
                {habit.name}
              </span>
              <span className="flex shrink-0">
                {(["up", "down"] as const).map((direction) => (
                  <button
                    key={direction}
                    ref={(node) => {
                      const key = `${id}:${direction}`;
                      if (node) buttons.current.set(key, node);
                      else buttons.current.delete(key);
                    }}
                    type="button"
                    aria-label={`${direction === "up" ? "Subir" : "Descer"} ${habit.name}`}
                    aria-disabled={
                      canMoveHabit(draft, id, direction) ? undefined : true
                    }
                    onClick={() => move(id, direction)}
                    className="inline-flex size-11 items-center justify-center rounded-full text-fg-2 transition-[background-color,scale] duration-100 ease-standard hover:bg-surface-2 active:scale-94 active:bg-surface-3 motion-reduce:active:scale-100 aria-disabled:cursor-default aria-disabled:text-fg-3/50 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100 aria-disabled:active:bg-transparent [&_svg]:size-5"
                  >
                    {direction === "up" ? (
                      <ChevronUp aria-hidden="true" />
                    ) : (
                      <ChevronDown aria-hidden="true" />
                    )}
                  </button>
                ))}
              </span>
            </m.li>
          );
        })}
      </ol>
      <output className="sr-only">{status}</output>
      <FieldError id={`${ids}-error`} className="mt-3">
        {error}
      </FieldError>
    </SheetContent>
  );
}

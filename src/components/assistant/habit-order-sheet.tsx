"use client";

import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { reorderHabitsAction } from "@/server/actions/habits";
import type { Habit } from "@/server/domain/habits";
import { HabitIcon } from "./habit-icon";
import { ReorderSheet } from "./reorder-sheet";

async function persist(ids: string[]): Promise<string | null> {
  try {
    return actionErrorMessage(await reorderHabitsAction({ ids }));
  } catch {
    return NETWORK_ERROR;
  }
}

/** "Ordem dos hábitos": the active habits (ReorderSheet). */
export function HabitOrderSheet({
  habits,
  onDone,
}: {
  habits: readonly Habit[];
  onDone: () => void;
}) {
  return (
    <ReorderSheet
      title="Ordem dos hábitos"
      description="Vale na lista, no Assistente e no Início."
      items={habits.map((habit) => ({
        id: habit.id,
        name: habit.name,
        icon: <HabitIcon icon={habit.icon} color={habit.color} />,
      }))}
      persist={persist}
      onDone={onDone}
    />
  );
}

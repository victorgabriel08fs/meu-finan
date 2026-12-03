"use client";

import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { reorderPersonalGoalsAction } from "@/server/actions/personal-goals";
import type { PersonalGoal } from "@/server/domain/personal-goals";
import { PersonalGoalIcon } from "./personal-goal-icon";
import { ReorderSheet } from "./reorder-sheet";

async function persist(ids: string[]): Promise<string | null> {
  try {
    return actionErrorMessage(await reorderPersonalGoalsAction({ ids }));
  } catch {
    return NETWORK_ERROR;
  }
}

/** "Ordem das metas": the active goals. */
export function PersonalGoalsOrderSheet({
  goals,
  onDone,
}: {
  goals: readonly PersonalGoal[];
  onDone: () => void;
}) {
  return (
    <ReorderSheet
      title="Ordem das metas"
      description="Vale na lista. No Assistente, as com prazo vêm antes."
      items={goals.map((goal) => ({
        id: goal.id,
        name: goal.name,
        icon: <PersonalGoalIcon area={goal.area} />,
      }))}
      persist={persist}
      onDone={onDone}
    />
  );
}

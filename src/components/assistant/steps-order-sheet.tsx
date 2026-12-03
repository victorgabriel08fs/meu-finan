"use client";

import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { reorderStepsAction } from "@/server/actions/personal-goals";
import type { PersonalGoalStep } from "@/server/domain/personal-goals";
import { ReorderSheet } from "./reorder-sheet";

/** "Ordem das etapas" of one goal. */
export function StepsOrderSheet({
  goalId,
  steps,
  onDone,
}: {
  goalId: string;
  steps: readonly PersonalGoalStep[];
  onDone: () => void;
}) {
  async function persist(ids: string[]): Promise<string | null> {
    try {
      return actionErrorMessage(await reorderStepsAction({ goalId, ids }));
    } catch {
      return NETWORK_ERROR;
    }
  }
  return (
    <ReorderSheet
      title="Ordem das etapas"
      items={steps.map((step) => ({ id: step.id, name: step.title }))}
      persist={persist}
      onDone={onDone}
    />
  );
}

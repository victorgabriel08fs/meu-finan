"use client";

import { PiggyBank } from "lucide-react";
import Link from "next/link";
import {
  areaLabel,
  deadlineStatusLabel,
  deadlineWarns,
} from "@/lib/personal-goals/labels";
import { deadlineStatus } from "@/lib/personal-goals/progress";
import { cn } from "@/lib/utils";
import type { PersonalGoal } from "@/server/domain/personal-goals";
import { GoalProgressBar, StepsCount } from "./goal-progress-bar";
import { PersonalGoalIcon } from "./personal-goal-icon";

/**
 * An active goal in "Metas": icon, name (the link to its detail), area and
 * deadline, the bar of its steps and the next one (marked on the detail and
 * in the Assistente, not here: a dense list makes for small targets).
 */
export function PersonalGoalCard({
  goal,
  today,
}: {
  goal: PersonalGoal;
  today: string;
}) {
  const status = deadlineStatus({
    deadline: goal.deadline,
    today,
    status: goal.status,
    completedOn: goal.completedOn,
  });
  const deadline = deadlineStatusLabel(status, goal.deadline, today);
  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-start gap-3">
        <PersonalGoalIcon area={goal.area} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link
            href={`/assistente/metas/${goal.id}`}
            className="text-body font-semibold text-pretty break-words hyphens-auto text-fg after:absolute after:inset-0"
          >
            {goal.name}
          </Link>
          <span className="text-caption text-fg-2">
            {areaLabel(goal.area)}
            {deadline ? (
              <>
                {" · "}
                <span
                  className={cn(
                    deadlineWarns(status) && "font-semibold text-warning",
                  )}
                >
                  {deadline}
                </span>
              </>
            ) : null}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <GoalProgressBar
          done={goal.progress.done}
          total={goal.progress.total}
          label={goal.name}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <StepsCount
            done={goal.progress.done}
            total={goal.progress.total}
            className="text-caption text-fg-2"
          />
          {goal.financialGoalId ? (
            <span className="inline-flex items-center gap-1 rounded-badge bg-surface-2 px-1.5 py-0.5 text-caption text-fg-2">
              <PiggyBank aria-hidden="true" className="size-3.5" />
              Meta financeira
            </span>
          ) : null}
        </div>
      </div>
      {goal.next ? (
        <p className="text-callout text-pretty break-words text-fg-2">
          <span className="font-semibold text-fg">Próximo:</span>{" "}
          {goal.next.title}
        </p>
      ) : null}
    </div>
  );
}

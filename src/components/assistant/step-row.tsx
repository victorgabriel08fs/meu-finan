"use client";

import { Pencil } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";
import type { PersonalGoalStep } from "@/server/domain/personal-goals";
import { CheckMark, HabitCheckButton } from "./habit-check-button";

/**
 * A step of a goal: its checkbox in the area's colour, the title (done:
 * --text-2 and struck through, colours only, so the box never changes) and
 * "Editar". Read-only (a done or archived goal): a static mark, no buttons.
 */
export function StepRow({
  step,
  color,
  busy,
  readOnly,
  onCheckedChange,
  onEdit,
}: {
  step: PersonalGoalStep;
  color: string;
  busy: boolean;
  readOnly: boolean;
  onCheckedChange: (done: boolean) => void;
  onEdit: () => void;
}) {
  return (
    <div className="flex min-h-13 items-center gap-2 py-1 pr-1 pl-2">
      {readOnly ? (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <CheckMark checked={step.done} color={color} />
          <span className="sr-only">{step.done ? "Feita: " : "Aberta: "}</span>
        </span>
      ) : (
        <HabitCheckButton
          checked={step.done}
          color={color}
          label={step.title}
          busy={busy}
          onCheckedChange={onCheckedChange}
        />
      )}
      {/* With large text the pencil wraps under the title, not the words. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-end">
        <span
          className={cn(
            "min-w-0 flex-[1_1_7rem] py-2 text-body text-pretty break-words hyphens-auto line-through transition-colors duration-160 ease-standard",
            step.done
              ? "text-fg-2 decoration-fg-3"
              : "text-fg decoration-transparent",
          )}
        >
          {step.title}
        </span>
        {readOnly ? null : (
          <IconButton
            label={`Editar “${step.title}”`}
            onClick={onEdit}
            className="[&_svg]:size-5"
          >
            <Pencil aria-hidden="true" />
          </IconButton>
        )}
      </span>
    </div>
  );
}

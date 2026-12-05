"use client";

import { Target } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { focusQuestion } from "@/lib/weekly-review/labels";
import {
  EASE_ENTER,
  FOCUS_LINE_MS,
  LIST_RISE_PX,
  REDUCED_FADE_MS,
} from "./motion";
import { WeekFocusForm } from "./week-focus-form";

/** "Seu foco nesta semana" under a line that grows; the sentence rises. */
export function FocusLabel({ children }: { children: string }) {
  const reduce = useReducedMotion() === true;
  return (
    <span className="flex flex-col gap-1 self-start">
      <span className="flex items-center gap-1.5 text-caption font-semibold text-fg-2">
        <Target aria-hidden="true" className="size-4 text-primary" />
        {children}
      </span>
      <m.span
        aria-hidden="true"
        className="block h-0.5 origin-left rounded-full bg-primary"
        initial={{ scaleX: reduce ? 1 : 0 }}
        animate={{ scaleX: 1 }}
        transition={{
          duration: (reduce ? 0 : FOCUS_LINE_MS) / 1000,
          ease: EASE_ENTER,
        }}
      />
    </span>
  );
}

/** The sentence of a focus, rising a little as it appears. */
export function FocusText({ children }: { children: string }) {
  const reduce = useReducedMotion() === true;
  return (
    <m.p
      className="text-headline text-pretty break-words text-fg"
      initial={{ opacity: 0, y: LIST_RISE_PX }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduce
          ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
          : { duration: FOCUS_LINE_MS / 1000, ease: EASE_ENTER }
      }
    >
      {children}
    </m.p>
  );
}

/**
 * The focus of the week on screen: chosen and editable in the current week,
 * read-only in a past one (left out when there was none).
 */
export function WeekFocusCurrent({
  weekStart,
  today,
  focus,
  editable,
}: {
  weekStart: string;
  today: string;
  focus: string | null;
  editable: boolean;
}) {
  if (!editable && focus === null) return null;
  return (
    <section
      id="foco-da-semana"
      aria-label={
        editable ? "Seu foco nesta semana" : "Seu foco naquela semana"
      }
      className="flex scroll-mt-16 flex-col gap-3 rounded-card bg-surface p-4 shadow-card"
    >
      <FocusLabel>
        {editable ? "Seu foco nesta semana" : "Seu foco naquela semana"}
      </FocusLabel>
      {editable ? (
        <WeekFocusForm
          weekStart={weekStart}
          question={focusQuestion(weekStart, today)}
          initial={focus}
          suggestions={[]}
        />
      ) : (
        <FocusText>{focus ?? ""}</FocusText>
      )}
    </section>
  );
}

"use client";

import { useId, useState } from "react";
import {
  ENERGY_LABELS,
  SLEEP_LEVELS,
  SLEEP_QUALITY_LABELS,
  type SleepLevel,
} from "@/lib/sleep/rules";
import { cn } from "@/lib/utils";
import type { SleepEntry } from "@/server/domain/sleep";
import { LevelPicker } from "./level-picker";
import { MOOD_NETWORK_ERROR } from "./mood-form";
import { SleepHoursStepper } from "./sleep-hours-stepper";
import { ENERGY_ICONS, SLEEP_QUALITY_ICONS } from "./sleep-levels-ui";

export const SLEEP_NETWORK_ERROR = MOOD_NETWORK_ERROR;

/**
 * Hours, quality and energy being edited, compared with the saved entry. The
 * hours start at the entry's, or at `defaultMinutes` (the last night recorded
 * or 7h, from the server: nothing in client storage).
 */
export function useSleepDraft(
  entry: SleepEntry | null,
  defaultMinutes: number,
) {
  const [minutes, setMinutes] = useState(entry?.minutes ?? defaultMinutes);
  const [quality, setQuality] = useState<SleepLevel | null>(
    entry?.quality ?? null,
  );
  const [energy, setEnergy] = useState<SleepLevel | null>(
    entry?.energy ?? null,
  );
  const complete = quality !== null && energy !== null;
  const unchanged =
    entry !== null &&
    minutes === entry.minutes &&
    quality === entry.quality &&
    energy === entry.energy;
  return {
    minutes,
    setMinutes,
    quality,
    setQuality,
    energy,
    setEnergy,
    complete,
    unchanged,
  };
}

export type SleepDraft = ReturnType<typeof useSleepDraft>;

/** The question, "Horas de sono", "Como você dormiu?" and "Sua energia no dia". */
export function SleepFields({
  question,
  questionAs: Question = "h2",
  questionId,
  draft,
  compact = false,
  disabled,
  arrowsSelect = true,
}: {
  question?: string;
  questionAs?: "h2" | "h3" | "p";
  /** Id for the question, when something outside names a region with it. */
  questionId?: string;
  draft: SleepDraft;
  compact?: boolean;
  disabled?: boolean;
  arrowsSelect?: boolean;
}) {
  const id = useId();
  const qualityId = `${id}-quality`;
  const energyId = `${id}-energy`;
  return (
    <div className={compact ? "flex flex-col gap-3" : "flex flex-col gap-4"}>
      {question ? (
        <Question
          id={questionId ?? `${id}-question`}
          className="text-headline text-fg"
        >
          {question}
        </Question>
      ) : null}
      <SleepHoursStepper
        value={draft.minutes}
        onChange={draft.setMinutes}
        compact={compact}
        disabled={disabled}
      />
      <div className="flex flex-col gap-2">
        <p id={qualityId} className="text-callout font-semibold text-fg">
          Como você dormiu?
        </p>
        <LevelPicker
          levels={SLEEP_LEVELS}
          labels={SLEEP_QUALITY_LABELS}
          icons={SLEEP_QUALITY_ICONS}
          value={draft.quality}
          onChange={draft.setQuality}
          labelledBy={qualityId}
          compact={compact}
          disabled={disabled}
          arrowsSelect={arrowsSelect}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p id={energyId} className="text-callout font-semibold text-fg">
          Sua energia no dia
        </p>
        <LevelPicker
          levels={SLEEP_LEVELS}
          labels={ENERGY_LABELS}
          icons={ENERGY_ICONS}
          value={draft.energy}
          onChange={draft.setEnergy}
          labelledBy={energyId}
          compact={compact}
          disabled={disabled}
          arrowsSelect={arrowsSelect}
        />
      </div>
    </div>
  );
}

/** What "Salvar" still waits for; null when nothing is missing. */
export function sleepMissing(draft: SleepDraft): string | null {
  if (draft.quality === null && draft.energy === null) {
    return "Falta escolher como dormiu e a energia.";
  }
  if (draft.quality === null) return "Falta escolher como dormiu.";
  if (draft.energy === null) return "Falta escolher a energia.";
  return null;
}

/** The hint under a disabled "Salvar", linked with aria-describedby. */
export function SleepMissingHint({
  id,
  draft,
  className,
}: {
  id: string;
  draft: SleepDraft;
  className?: string;
}) {
  const missing = sleepMissing(draft);
  if (!missing) return null;
  return (
    <p id={id} className={cn("text-caption text-fg-3", className)}>
      {missing}
    </p>
  );
}

/** The server's message, or the network error, for a toast. */
export function sleepErrorOf(failure: {
  serverError?: string;
  validationErrors?: unknown;
}): string {
  return failure.serverError ?? SLEEP_NETWORK_ERROR;
}

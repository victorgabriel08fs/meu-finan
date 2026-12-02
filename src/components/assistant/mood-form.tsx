"use client";

import { useId, useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MOOD_NOTE_MAX,
  type MoodLevel,
  normalizeMoodNote,
} from "@/lib/mood/levels";
import type { MoodEntry } from "@/server/domain/mood";
import { MoodPicker } from "./mood-picker";

export const MOOD_NETWORK_ERROR =
  "Não conseguimos salvar. Verifique a conexão.";

/** The counter shows from this many characters on. */
const COUNTER_FROM = 100;

/** Level and note being edited, compared with the saved entry. */
export function useMoodDraft(entry: MoodEntry | null) {
  const [level, setLevel] = useState<MoodLevel | null>(entry?.level ?? null);
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<string>();
  const unchanged =
    entry !== null &&
    level === entry.level &&
    normalizeMoodNote(note) === entry.note;
  return { level, setLevel, note, setNote, error, setError, unchanged };
}

export type MoodDraft = ReturnType<typeof useMoodDraft>;

/** The question, the five moods and "Quer anotar algo?" (doc 02 §6.21). */
export function MoodFields({
  question,
  questionAs: Question = "h2",
  draft,
  disabled,
}: {
  question: string;
  questionAs?: "h2" | "h3" | "p";
  draft: MoodDraft;
  disabled?: boolean;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const errorId = `${id}-error`;
  const counterId = `${id}-counter`;
  const showCounter = draft.note.length >= COUNTER_FROM;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <Question id={`${id}-question`} className="text-headline text-fg">
          {question}
        </Question>
        <MoodPicker
          value={draft.level}
          onChange={(level) => {
            draft.setLevel(level);
            draft.setError(undefined);
          }}
          labelledBy={`${id}-question`}
          disabled={disabled}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={noteId}>Quer anotar algo?</Label>
        <Input
          id={noteId}
          value={draft.note}
          maxLength={MOOD_NOTE_MAX}
          placeholder="Opcional"
          autoComplete="off"
          enterKeyHint="done"
          disabled={disabled}
          onChange={(event) => {
            draft.setNote(event.target.value);
            draft.setError(undefined);
          }}
          aria-invalid={draft.error ? true : undefined}
          aria-describedby={
            [draft.error ? errorId : null, showCounter ? counterId : null]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        {showCounter ? (
          <p id={counterId} className="text-right text-caption text-fg-3">
            {draft.note.length}/{MOOD_NOTE_MAX}
          </p>
        ) : null}
        <FieldError id={errorId}>{draft.error}</FieldError>
      </div>
    </div>
  );
}

/** The note field's error, or the server's message for a toast. */
export function moodErrorOf(failure: {
  serverError?: string;
  validationErrors?: { fieldErrors?: Record<string, string[] | undefined> };
}): { field?: string; toast?: string } {
  const field = failure.validationErrors?.fieldErrors?.note?.[0];
  if (field) return { field };
  return { toast: failure.serverError ?? MOOD_NETWORK_ERROR };
}

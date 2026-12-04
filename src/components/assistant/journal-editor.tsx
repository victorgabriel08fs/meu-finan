"use client";

import { m, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { toastWithUndo } from "@/components/ui/toast";
import { pageDeletedLabel, wordsLabel } from "@/lib/journal/labels";
import { JOURNAL_CONFLICT } from "@/lib/journal/messages";
import {
  answeredPrompts,
  EMPTY_JOURNAL,
  isEmptyJournal,
  type JournalFields,
  type JournalPromptId,
  normalizeJournalFields,
  promptField,
  wordCount,
} from "@/lib/journal/rules";
import {
  deleteJournalEntryAction,
  saveJournalEntryAction,
} from "@/server/actions/journal";
import { JournalDayNav } from "./journal-day-nav";
import { JournalPromptCards } from "./journal-prompt-cards";
import { JournalSaveStatus } from "./journal-save-status";
import { JournalWritingArea } from "./journal-writing-area";
import { REDUCED_FADE_MS, SAVE_SWAP_MS } from "./motion";
import { useJournalAutosave } from "./use-journal-autosave";

export type JournalEditorInitial = {
  fields: JournalFields;
  revision: number;
  /** ISO time of the last save, or null for a page not written yet. */
  savedAt: string | null;
};

/**
 * The page of a day: the free text, the guided prompts and the autosave, with
 * the day's context beside it. Its state starts from `initial` once (the page
 * passes `key={day}`); later server renders never overwrite what is typed.
 */
export function JournalEditor({
  day,
  today,
  timeZone,
  initial,
  openPrompt,
  context,
}: {
  day: string;
  today: string;
  timeZone: string;
  initial: JournalEditorInitial;
  openPrompt: JournalPromptId | null;
  /** "Neste dia" (server-rendered). */
  context: ReactNode;
}) {
  const isToday = day === today;
  const reduce = useReducedMotion() === true;
  const autosave = useJournalAutosave({
    day,
    initial: initial.fields,
    initialRevision: initial.revision,
    initialSavedAt: initial.savedAt,
  });
  const { fields, state } = autosave;
  const [open, setOpen] = useState<JournalPromptId[]>(() => {
    const answered = answeredPrompts(initial.fields);
    return openPrompt && !answered.includes(openPrompt)
      ? [...answered, openPrompt]
      : answered;
  });
  const [focusRequest, setFocusRequest] = useState<{
    id: JournalPromptId;
    tap: boolean;
  } | null>(openPrompt ? { id: openPrompt, tap: false } : null);
  const [announcement, setAnnouncement] = useState("");
  const [generation, setGeneration] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  // A blank page of today invites writing; a day gone by is reread, so no
  // keyboard pops up there.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, after hydration
  useEffect(() => {
    if (!openPrompt && isToday && isEmptyJournal(initial.fields)) {
      area.current?.focus();
    }
  }, []);

  function openOne(id: JournalPromptId) {
    setOpen((current) => (current.includes(id) ? current : [...current, id]));
    setFocusRequest({ id, tap: true });
  }

  function closeOne(id: JournalPromptId) {
    setOpen((current) => current.filter((each) => each !== id));
    if (focusRequest?.id === id) setFocusRequest(null);
  }

  async function remove() {
    if (autosave.busy() || deleting) return;
    setDeleting(true);
    let failure: string | null = null;
    let removed: JournalFields | null = null;
    try {
      const result = await deleteJournalEntryAction({ day });
      failure = actionErrorMessage(result);
      removed = result?.data ?? null;
    } catch {
      failure = NETWORK_ERROR;
    }
    setDeleting(false);
    if (failure) {
      toast(failure);
      return;
    }
    const snapshot = normalizeJournalFields(removed ?? fields);
    autosave.reset(EMPTY_JOURNAL, 0, null);
    setOpen([]);
    setFocusRequest(null);
    setGeneration((value) => value + 1);
    setAnnouncement("Página apagada.");
    toastWithUndo(pageDeletedLabel(day, today), () => {
      void undo(snapshot);
    });
  }

  async function undo(snapshot: JournalFields) {
    let failure: string | null = null;
    try {
      const result = await saveJournalEntryAction({
        day,
        revision: 0,
        ...snapshot,
      });
      failure = actionErrorMessage(result);
      if (!failure && result?.data) {
        autosave.reset(snapshot, result.data.revision, result.data.updatedAt);
        setOpen(answeredPrompts(snapshot));
        setGeneration((value) => value + 1);
        setAnnouncement("Página de volta.");
      }
    } catch {
      failure = NETWORK_ERROR;
    }
    if (failure) toast(failure);
  }

  const words = wordCount(fields);

  return (
    <div className="flex flex-col gap-4">
      {/* Sticks under the compact header bar, so "Não salvo" and "Tentar de
          novo" stay in sight wherever the person is writing. */}
      <div className="sticky top-[calc(3.25rem+env(safe-area-inset-top))] z-9 -mx-gutter flex min-h-11 flex-wrap items-center justify-between gap-x-2 bg-bar px-gutter backdrop-blur-lg">
        <JournalDayNav day={day} today={today} />
        <JournalSaveStatus
          state={state}
          timeZone={timeZone}
          announcement={announcement}
          onRetry={autosave.retry}
        />
      </div>
      {state.status === "conflict" ? (
        <div className="flex flex-col items-start gap-3 rounded-card bg-warning-soft px-4 py-3 text-callout text-warning sm:flex-row sm:items-center sm:justify-between">
          <p className="text-pretty">{JOURNAL_CONFLICT}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Recarregar
          </Button>
        </div>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="lg:col-start-2 lg:row-start-1">{context}</div>
        <m.div
          key={generation}
          initial={generation === 0 ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: (reduce ? REDUCED_FADE_MS : SAVE_SWAP_MS) / 1000,
          }}
          className="flex flex-col gap-5 rounded-card bg-surface p-4 shadow-card lg:col-start-1 lg:row-start-1"
        >
          <JournalWritingArea
            ref={area}
            isToday={isToday}
            value={fields.body ?? ""}
            onChange={(value) => autosave.setField("body", value)}
            onBlur={autosave.flush}
          />
          <JournalPromptCards
            isToday={isToday}
            fields={fields}
            open={open}
            focusRequest={focusRequest}
            onOpen={openOne}
            onClose={closeOne}
            onChange={(id, value) => autosave.setField(promptField(id), value)}
            onBlur={autosave.flush}
          />
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
            <span className="text-caption text-fg-3">{wordsLabel(words)}</span>
            {state.revision > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                loading={deleting}
                onClick={() => void remove()}
                className="-mr-2 text-danger hover:bg-danger-soft/60"
              >
                Apagar a página
              </Button>
            ) : null}
          </div>
        </m.div>
      </div>
    </div>
  );
}

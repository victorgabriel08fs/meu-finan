"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toastWithUndo } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  normalizeWeeklyFocus,
  WEEKLY_FOCUS_MAX,
} from "@/lib/weekly-review/week";
import { saveWeeklyFocusAction } from "@/server/actions/weekly-review";
import {
  CHECK_DRAW_MS,
  EASE_ENTER,
  EASE_STANDARD,
  FOCUS_SAVED_MS,
  REDUCED_FADE_MS,
  SELECTION_SPRING,
  SUGGESTION_STAGGER_MS,
  staggerDelay,
} from "./motion";

/** The counter shows from 80% of the limit on. */
const COUNTER_FROM = Math.floor(WEEKLY_FOCUS_MAX * 0.8);

/**
 * The focus of a week: a question, one short sentence, suggestions that only
 * fill the field, "Salvar foco". Saved, it turns into the sentence with
 * "Editar" and "Remover" (with "Desfazer") in the same grid cell, so nothing
 * below jumps. Nothing is kept on the device.
 */
export function WeekFocusForm({
  weekStart,
  question,
  initial,
  suggestions,
}: {
  weekStart: string;
  question: string;
  initial: string | null;
  suggestions: readonly string[];
}) {
  const id = useId();
  const reduce = useReducedMotion() === true;
  const input = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(initial);
  const [editing, setEditing] = useState(initial === null);
  const [text, setText] = useState(initial ?? "");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [focusField, setFocusField] = useState(false);
  const [focusEdit, setFocusEdit] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusField && editing) {
      input.current?.focus();
      setFocusField(false);
    }
    if (focusEdit && !editing) {
      editButton.current?.focus();
      setFocusEdit(false);
    }
  }, [focusField, focusEdit, editing]);

  /** Back to the saved sentence without saving; the focus goes to "Editar". */
  function cancel() {
    if (saved === null) return;
    setText(saved);
    setError(undefined);
    setEditing(false);
    setJustSaved(false);
    setFocusEdit(true);
  }

  const clean = normalizeWeeklyFocus(text);
  const unchanged = clean === null || clean === saved;

  async function save(focus: string): Promise<string | null | undefined> {
    setPending(true);
    setError(undefined);
    try {
      const result = await saveWeeklyFocusAction({ weekStart, focus });
      const failure = actionErrorMessage(result);
      if (failure) {
        setError(failure);
        return undefined;
      }
      return result?.data?.previous ?? null;
    } catch {
      setError(NETWORK_ERROR);
      return undefined;
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || unchanged || clean === null) return;
    const outcome = await save(clean);
    if (outcome === undefined) {
      input.current?.focus();
      return;
    }
    setSaved(clean);
    setText(clean);
    setEditing(false);
    setJustSaved(true);
    setAnnounce("Foco salvo.");
  }

  async function remove() {
    if (pending || saved === null) return;
    const outcome = await save("");
    if (outcome === undefined) return;
    const previous = outcome ?? saved;
    setSaved(null);
    setText("");
    setEditing(true);
    setJustSaved(false);
    setAnnounce("Foco removido.");
    toastWithUndo("Foco removido.", async () => {
      const back = await save(previous);
      if (back === undefined) return;
      setSaved(previous);
      setText(previous);
      setEditing(false);
      setAnnounce("Foco salvo.");
    });
  }

  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const swap = reduce
    ? fade
    : { duration: FOCUS_SAVED_MS / 1000, ease: EASE_STANDARD };
  const showSuggestions = editing && text === "" && suggestions.length > 0;

  return (
    <div className="flex flex-col">
      <output className="sr-only">{announce}</output>
      <m.div
        layout={reduce ? false : "size"}
        transition={SELECTION_SPRING}
        className="grid [grid-template-areas:'s']"
      >
        <AnimatePresence initial={false}>
          {editing ? (
            <m.form
              key="form"
              onSubmit={submit}
              noValidate
              className="flex flex-col gap-2 [grid-area:s]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={swap}
            >
              <Label htmlFor={`${id}-focus`}>{question}</Label>
              {showSuggestions ? (
                <div className="flex flex-col gap-1">
                  <p id={`${id}-tips`} className="text-caption text-fg-3">
                    Sugestões
                  </p>
                  <ul
                    aria-labelledby={`${id}-tips`}
                    className="flex flex-wrap gap-2"
                  >
                    {suggestions.map((suggestion, index) => (
                      <m.li
                        key={suggestion}
                        initial={
                          reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }
                        }
                        animate={{ opacity: 1, scale: 1 }}
                        transition={
                          reduce
                            ? fade
                            : {
                                duration: 0.2,
                                ease: EASE_ENTER,
                                delay: staggerDelay(
                                  index,
                                  SUGGESTION_STAGGER_MS,
                                  5,
                                ),
                              }
                        }
                      >
                        <m.button
                          type="button"
                          whileTap={reduce ? undefined : { scale: 0.94 }}
                          onClick={() => {
                            setText(suggestion.slice(0, WEEKLY_FOCUS_MAX));
                            setError(undefined);
                            input.current?.focus();
                          }}
                          className="min-h-11 rounded-chip bg-surface-2 px-3 py-2 text-left text-callout text-fg transition-colors hover:bg-surface-3"
                        >
                          {suggestion}
                        </m.button>
                      </m.li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Input
                ref={input}
                id={`${id}-focus`}
                value={text}
                maxLength={WEEKLY_FOCUS_MAX}
                autoComplete="off"
                enterKeyHint="done"
                placeholder="Uma frase curta"
                onChange={(event) => {
                  setText(event.target.value);
                  setError(undefined);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && saved !== null) {
                    event.preventDefault();
                    cancel();
                  }
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={
                  cn(`${id}-help`, error && `${id}-error`) || undefined
                }
              />
              <FieldError id={`${id}-error`}>{error}</FieldError>
              <div className="flex min-h-5 flex-wrap items-start justify-between gap-x-3">
                <p id={`${id}-help`} className="text-caption text-fg-3">
                  Ele aparece no Resumo durante a semana.
                </p>
                {text.length >= COUNTER_FROM ? (
                  <p
                    className={cn(
                      "text-caption tabular-nums",
                      text.length >= WEEKLY_FOCUS_MAX
                        ? "font-semibold text-warning"
                        : "text-fg-3",
                    )}
                  >
                    {`${text.length} de ${WEEKLY_FOCUS_MAX}`}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={pending} disabled={unchanged}>
                  Salvar foco
                </Button>
                {saved !== null ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={pending}
                    onClick={cancel}
                  >
                    Cancelar
                  </Button>
                ) : null}
              </div>
            </m.form>
          ) : (
            <m.div
              key="saved"
              className="flex flex-col gap-2 [grid-area:s]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={swap}
            >
              <p className="flex items-start gap-2 text-headline text-pretty break-words text-fg">
                {justSaved ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="mt-0.5 size-5 shrink-0 text-primary"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <m.path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      initial={{ pathLength: reduce ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: (reduce ? 0 : CHECK_DRAW_MS) / 1000,
                        ease: EASE_ENTER,
                      }}
                    />
                  </svg>
                ) : null}
                <span className="min-w-0">{saved}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  ref={editButton}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    setText(saved ?? "");
                    setEditing(true);
                    setFocusField(true);
                  }}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11"
                  loading={pending}
                  onClick={remove}
                >
                  Remover
                </Button>
              </div>
              <FieldError id={`${id}-saved-error`}>{error}</FieldError>
            </m.div>
          )}
        </AnimatePresence>
      </m.div>
    </div>
  );
}

"use client";

import { X } from "lucide-react";
import { LayoutGroup, m, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { Label } from "@/components/ui/label";
import { promptQuestion, promptShort } from "@/lib/journal/labels";
import {
  JOURNAL_ANSWER_MAX,
  JOURNAL_PROMPTS,
  type JournalFields,
  type JournalPromptId,
} from "@/lib/journal/rules";
import { JOURNAL_PROMPT_ICONS } from "./journal-prompts-ui";
import { GrowingTextarea } from "./journal-writing-area";
import {
  EASE_ENTER,
  LIST_ENTER_MS,
  LIST_RISE_PX,
  PROMPT_CARD_STAGGER_MS,
  REDUCED_FADE_MS,
  SELECTION_SPRING,
  staggerDelay,
} from "./motion";

/** Focus fallback when no layout animation ends (it was skipped). */
const FOCUS_FALLBACK_MS = 450;

/**
 * "Perguntas, se quiser": a card per prompt not open yet; tapping one turns it
 * into its field (shared `layoutId`) and focuses it once the motion ends. An
 * empty field closes back into its card with the X; with text, the person
 * clears it first. Reduced motion: an immediate swap with a fade.
 */
export function JournalPromptCards({
  isToday,
  fields,
  open,
  focusRequest,
  onOpen,
  onClose,
  onChange,
  onBlur,
}: {
  isToday: boolean;
  fields: JournalFields;
  open: readonly JournalPromptId[];
  /**
   * The prompt to focus when its field appears (null: none); `tap` when a
   * gesture opened it (only then may it fade in: never on hydration).
   */
  focusRequest: { id: JournalPromptId; tap: boolean } | null;
  onOpen: (id: JournalPromptId) => void;
  onClose: (id: JournalPromptId) => void;
  onChange: (id: JournalPromptId, value: string) => void;
  onBlur: () => void;
}) {
  const titleId = useId();
  const reduce = useReducedMotion() === true;
  const closed = JOURNAL_PROMPTS.filter((prompt) => !open.includes(prompt.id));
  const opened = JOURNAL_PROMPTS.filter((prompt) => open.includes(prompt.id));
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-caption font-semibold text-fg-3">
        Perguntas, se quiser
      </h2>
      <LayoutGroup>
        {opened.length > 0 ? (
          <div className="flex flex-col gap-4">
            {opened.map((prompt) => (
              <PromptField
                key={prompt.id}
                id={prompt.id}
                isToday={isToday}
                value={fields[prompt.field] ?? ""}
                focus={focusRequest?.id === prompt.id}
                tapped={
                  focusRequest?.id === prompt.id && focusRequest.tap === true
                }
                reduce={reduce}
                onChange={(value) => onChange(prompt.id, value)}
                onBlur={onBlur}
                onClose={() => onClose(prompt.id)}
              />
            ))}
          </div>
        ) : null}
        {closed.length > 0 ? (
          <ul className="grid gap-2 lg:grid-cols-3">
            {closed.map((prompt, index) => {
              const Icon = JOURNAL_PROMPT_ICONS[prompt.id];
              return (
                <m.li
                  key={prompt.id}
                  layout={reduce ? false : "position"}
                  initial={{ opacity: 0, y: LIST_RISE_PX }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduce
                      ? { duration: REDUCED_FADE_MS / 1000, y: { duration: 0 } }
                      : {
                          duration: LIST_ENTER_MS / 1000,
                          ease: EASE_ENTER,
                          delay: staggerDelay(index, PROMPT_CARD_STAGGER_MS, 3),
                          layout: SELECTION_SPRING,
                        }
                  }
                  className="flex"
                >
                  <m.button
                    type="button"
                    layoutId={reduce ? undefined : `prompt-${prompt.id}`}
                    transition={SELECTION_SPRING}
                    onClick={() => onOpen(prompt.id)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-surface-2 px-4 py-3 text-left text-callout text-fg transition-colors hover:bg-surface-3"
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-fg-2"
                    />
                    <span className="min-w-0 break-words">
                      {promptQuestion(prompt.id, isToday)}
                    </span>
                  </m.button>
                </m.li>
              );
            })}
          </ul>
        ) : null}
      </LayoutGroup>
    </section>
  );
}

function PromptField({
  id,
  isToday,
  value,
  focus,
  tapped,
  reduce,
  onChange,
  onBlur,
  onClose,
}: {
  id: JournalPromptId;
  isToday: boolean;
  value: string;
  focus: boolean;
  tapped: boolean;
  reduce: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
  onClose: () => void;
}) {
  const fieldId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const Icon = JOURNAL_PROMPT_ICONS[id];

  function focusInput() {
    const node = input.current;
    if (node && document.activeElement !== node) {
      node.focus({ preventScroll: false });
    }
  }

  // Focus at the end of the layout animation; at once with reduced motion or
  // when the field was open from the start (`?pergunta=`).
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the field appears
  useEffect(() => {
    if (!focus) return;
    if (reduce || !tapped) {
      focusInput();
      return;
    }
    const timer = setTimeout(focusInput, FOCUS_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <m.div
      layoutId={reduce ? undefined : `prompt-${id}`}
      transition={SELECTION_SPRING}
      initial={tapped && reduce ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      onLayoutAnimationComplete={focus ? focusInput : undefined}
      className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3"
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Label htmlFor={fieldId} className="flex min-w-0 items-center gap-2">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-fg-2" />
          <span className="min-w-0 break-words">
            {promptQuestion(id, isToday)}
          </span>
        </Label>
        {value === "" ? (
          <IconButton
            label={`Fechar a pergunta “${promptShort(id)}”`}
            onClick={onClose}
            className="-my-1 -mr-1.5 [&_svg]:size-5"
          >
            <X aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>
      <div className="rounded-control border border-border bg-surface px-3 py-2.5 transition-colors focus-within:border-primary">
        <GrowingTextarea
          ref={input}
          id={fieldId}
          value={value}
          rows={2}
          maxLength={JOURNAL_ANSWER_MAX}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          className="min-h-16"
        />
      </div>
    </m.div>
  );
}

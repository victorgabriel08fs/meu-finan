"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import {
  type ComponentProps,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Label } from "@/components/ui/label";
import { counterLabel } from "@/lib/journal/labels";
import { JOURNAL_BODY_MAX, JOURNAL_COUNTER_FROM } from "@/lib/journal/rules";
import { cn } from "@/lib/utils";
import {
  EASE_ENTER,
  EASE_EXIT,
  REDUCED_FADE_MS,
  SAVE_SWAP_MS,
  WRITE_BLUR_LINE_MS,
  WRITE_FOCUS_LINE_MS,
} from "./motion";

// useLayoutEffect warns on the server; the height only matters in a browser.
const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Grows a textarea to its content: the page scrolls, never the field. */
export function useAutoGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useBrowserLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);
  return ref;
}

/**
 * A growing textarea of the Diário (the answers use it too): no border of its
 * own, the card around it shows the focus.
 */
export function GrowingTextarea({
  ref: forwarded,
  value,
  className,
  ...props
}: Omit<ComponentProps<"textarea">, "value"> & { value: string }) {
  const ref = useAutoGrow(value);
  useImperativeHandle(forwarded, () => ref.current as HTMLTextAreaElement);
  return (
    <textarea
      ref={ref}
      value={value}
      autoComplete="off"
      className={cn(
        "block w-full resize-none overflow-hidden bg-transparent text-input leading-relaxed text-fg outline-none placeholder:text-fg-3",
        className,
      )}
      {...props}
    />
  );
}

/**
 * "Como foi o seu dia?": the free text of the page. On focus the border turns
 * primary and a line grows on top (only the colour with reduced motion); the
 * counter shows from 80% of the limit, in a row whose height is always kept.
 */
export function JournalWritingArea({
  ref,
  isToday,
  value,
  onChange,
  onBlur,
}: {
  ref?: Ref<HTMLTextAreaElement>;
  isToday: boolean;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const id = useId();
  const counterId = useId();
  const reduce = useReducedMotion() === true;
  const [focused, setFocused] = useState(false);
  const share = value.length / JOURNAL_BODY_MAX;
  const showCounter = share >= JOURNAL_COUNTER_FROM;
  const full = value.length >= JOURNAL_BODY_MAX;
  // Read aloud only when crossing 80% and the limit.
  const crossing = full ? "full" : showCounter ? "near" : "none";
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {isToday ? "Como foi o seu dia?" : "Como foi esse dia?"}
      </Label>
      <div
        className={cn(
          "relative overflow-hidden rounded-control border bg-surface px-4 py-3 transition-colors ease-standard",
          reduce ? "duration-120" : "duration-200",
          focused ? "border-primary" : "border-border",
        )}
      >
        <m.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left bg-primary"
          initial={false}
          animate={{ scaleX: focused && !reduce ? 1 : 0 }}
          transition={{
            duration:
              (focused ? WRITE_FOCUS_LINE_MS : WRITE_BLUR_LINE_MS) / 1000,
            ease: focused ? EASE_ENTER : EASE_EXIT,
          }}
        />
        <GrowingTextarea
          ref={ref}
          id={id}
          value={value}
          rows={6}
          maxLength={JOURNAL_BODY_MAX}
          placeholder="Escreva do seu jeito. Ninguém mais no app vê."
          aria-describedby={showCounter ? counterId : undefined}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur();
          }}
          className="min-h-48 lg:min-h-72"
        />
      </div>
      <div className="flex h-5 justify-end">
        <AnimatePresence initial={false}>
          {showCounter ? (
            <m.span
              id={counterId}
              key="counter"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                duration: (reduce ? REDUCED_FADE_MS : SAVE_SWAP_MS) / 1000,
              }}
              className={cn(
                "text-caption tabular-nums transition-colors",
                full ? "text-warning" : "text-fg-3",
              )}
            >
              {counterLabel(value.length, JOURNAL_BODY_MAX)}
            </m.span>
          ) : null}
        </AnimatePresence>
        <span className="sr-only" aria-live="polite">
          {crossing === "full"
            ? "Você chegou ao limite de caracteres."
            : crossing === "near"
              ? "Perto do limite de caracteres."
              : ""}
        </span>
      </div>
    </div>
  );
}

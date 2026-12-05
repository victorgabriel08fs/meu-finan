"use client";

import { Check, X } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useAction } from "next-safe-action/hooks";
import { type KeyboardEvent, useRef, useState } from "react";
import { toast } from "sonner";
import {
  IMPULSE_MARK_LABEL,
  IMPULSE_MARK_NO,
  IMPULSE_MARK_YES,
} from "@/lib/impulse/copy";
import { cn } from "@/lib/utils";
import { setImpulseMarkAction } from "@/server/actions/impulse";
import { MOOD_NETWORK_ERROR } from "./mood-form";
import { MARK_PILL, POP_SPRING, PRESS_SCALE, REDUCED_FADE_MS } from "./motion";

const OPTIONS = [
  { value: true, label: IMPULSE_MARK_YES, icon: Check },
  { value: false, label: IMPULSE_MARK_NO, icon: X },
] as const;

/**
 * "Foi impulso?" of one expense: two chips as a radio group; a tap on the
 * marked one clears it. Saved at once, optimistic, back to what it was on an
 * error. Arrows move and pick, Space or Enter toggles. Motion: the pill
 * slides on the selection spring and the icon pops; reduced motion: a quick
 * fade.
 */
export function ImpulseMarkToggle({
  transactionId,
  mark,
  onChange,
}: {
  transactionId: string;
  mark: boolean | null;
  /** The mark shown, as soon as it changes (the row dims on "Não foi"). */
  onChange?: (mark: boolean | null) => void;
}) {
  const reduce = useReducedMotion();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [value, setValue] = useState(mark);
  const [saved, setSaved] = useState(mark);
  const [picked, setPicked] = useState(false);
  // A new mark from the server (after refresh) replaces the local one.
  if (mark !== saved) {
    setSaved(mark);
    setValue(mark);
  }
  const save = useAction(setImpulseMarkAction, {
    onError: ({ error }) => {
      setValue(saved);
      onChange?.(saved);
      toast.error(error.serverError ?? MOOD_NETWORK_ERROR);
    },
  });

  function choose(next: boolean | null) {
    if (next === value) return;
    setPicked(true);
    setValue(next);
    onChange?.(next);
    save.execute({ transactionId, impulse: next });
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (
      !["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)
    ) {
      return;
    }
    event.preventDefault();
    const next = (index + 1) % OPTIONS.length;
    refs.current[next]?.focus();
    choose(OPTIONS[next]?.value ?? null);
  }

  const focusable = value === false ? 1 : 0;
  return (
    <div
      role="radiogroup"
      aria-label={IMPULSE_MARK_LABEL}
      className="flex flex-wrap gap-2"
    >
      {OPTIONS.map((option, index) => {
        const checked = value === option.value;
        const Icon = option.icon;
        return (
          <m.button
            key={option.label}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === focusable ? 0 : -1}
            onClick={() => choose(checked ? null : option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            whileTap={reduce ? undefined : { scale: PRESS_SCALE }}
            transition={MARK_PILL}
            // 44px of target around a 32px chip.
            className="group relative -my-1.5 flex min-h-11 max-w-full items-center py-1.5"
          >
            <span
              className={cn(
                "relative isolate flex min-h-8 max-w-full items-center gap-1.5 whitespace-normal rounded-chip px-3 py-1 text-callout font-semibold transition-colors duration-160",
                checked
                  ? "text-on-primary-soft"
                  : "bg-surface-2 text-fg-2 group-hover:text-fg",
              )}
            >
              <AnimatePresence initial={false}>
                {checked ? (
                  <m.span
                    aria-hidden="true"
                    layoutId={
                      reduce ? undefined : `impulse-mark-${transactionId}`
                    }
                    // Only a pick made here fades in: the server render never
                    // depends on the reduced-motion preference.
                    initial={reduce && picked ? { opacity: 0 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={
                      reduce ? { duration: REDUCED_FADE_MS / 1000 } : MARK_PILL
                    }
                    className="absolute inset-0 -z-10 rounded-chip bg-primary-soft"
                  />
                ) : null}
              </AnimatePresence>
              <m.span
                aria-hidden="true"
                className="flex"
                key={checked && picked && !reduce ? "on" : "off"}
                initial={checked && picked && !reduce ? { scale: 0.6 } : false}
                animate={{ scale: 1 }}
                transition={POP_SPRING}
              >
                <Icon className="size-4" strokeWidth={2} />
              </m.span>
              {option.label}
            </span>
          </m.button>
        );
      })}
    </div>
  );
}

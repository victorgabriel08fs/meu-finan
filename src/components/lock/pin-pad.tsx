"use client";

import { Delete } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { PIN_LENGTH } from "@/lib/security/pin";
import { cn } from "@/lib/utils";
import { EASE_STANDARD, PIN_SHAKE_MS, PIN_SHAKE_PX } from "./motion";

export type PinKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "backspace";

/** The PIN after a key: a digit up to six, or one less. */
export function pressPinKey(value: string, key: PinKey): string {
  if (key === "backspace") return value.slice(0, -1);
  return value.length >= PIN_LENGTH ? value : `${value}${key}`;
}

/** A physical key as a PIN key (digits, the numpad, Backspace), or null. */
export function pinKeyOf(key: string): PinKey | null {
  if (/^[0-9]$/.test(key)) return key as PinKey;
  if (key === "Backspace") return "backspace";
  return null;
}

/** Vibrate on a wrong PIN only with motion allowed and where the browser can. */
export function shouldVibrate(
  reduce: boolean,
  nav: Pick<Navigator, "vibrate"> | undefined,
): boolean {
  return !reduce && typeof nav?.vibrate === "function";
}

const ROWS: (PinKey | null)[][] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [null, "0", "backspace"],
];

type PinPadProps = {
  value: string;
  onChange: (value: string) => void;
  /** Called on the sixth digit: there is no Enter. */
  onComplete: (pin: string) => void;
  disabled?: boolean;
  /** A wrong PIN: the dots turn red and shake, then clear. */
  invalid?: boolean;
  /** The element that names the pad ("PIN", "Crie um PIN novo"). */
  labelId: string;
  autoFocus?: boolean;
  /** Under the dots, in a slot of reserved height (error, "Verificando…"). */
  status?: ReactNode;
  /** Sending: the keys stay disabled but do not dim (no flicker). */
  verifying?: boolean;
};

/**
 * The PIN pad of the idle lock (doc 02 §6.1): six dots and a 3×4 keypad. No
 * <input>, so no autofill, no password manager and no system keyboard pushing
 * the layer; the physical keyboard works on the focused pad (digits, the
 * numpad, Backspace).
 */
export function PinPad({
  value,
  onChange,
  onComplete,
  disabled = false,
  invalid = false,
  labelId,
  autoFocus = false,
  status,
  verifying = false,
}: PinPadProps) {
  const reduce = useReducedMotion() === true;
  const groupRef = useRef<HTMLDivElement>(null);
  // Read by the timer without restarting it.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    // Not a keyboard focus: no ring around the whole pad on load (typing
    // still works); Tab and the arrows show it through :focus-visible.
    if (autoFocus)
      groupRef.current?.focus({ focusVisible: false } as FocusOptions);
  }, [autoFocus]);

  // The dots clear once the shake (or, with reduced motion, the red) is over.
  useEffect(() => {
    if (!invalid) return;
    const timer = window.setTimeout(
      () => onChangeRef.current(""),
      PIN_SHAKE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [invalid]);

  // A short buzz on a wrong PIN; with reduced motion, only the colour.
  useEffect(() => {
    if (invalid && shouldVibrate(reduce, navigator)) navigator.vibrate(40);
  }, [invalid, reduce]);

  const press = (key: PinKey) => {
    if (disabled) return;
    const base = invalid ? "" : value;
    const next = pressPinKey(base, key);
    if (next === value && !invalid) return;
    onChange(next);
    if (next.length === PIN_LENGTH && base.length < PIN_LENGTH) {
      onComplete(next);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = pinKeyOf(event.key);
    if (!key) return;
    event.preventDefault();
    press(key);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of keys, not a fieldset of inputs
    <div
      ref={groupRef}
      role="group"
      aria-labelledby={labelId}
      aria-disabled={disabled || undefined}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the pad takes typed digits
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="flex flex-col items-center gap-3 rounded-card py-2 outline-offset-4"
    >
      <m.div
        aria-hidden="true"
        className="flex gap-4"
        animate={
          invalid && !reduce
            ? {
                x: [
                  0,
                  -PIN_SHAKE_PX,
                  PIN_SHAKE_PX,
                  -PIN_SHAKE_PX,
                  PIN_SHAKE_PX,
                  -PIN_SHAKE_PX,
                  PIN_SHAKE_PX,
                  0,
                ],
              }
            : { x: 0 }
        }
        transition={{ duration: PIN_SHAKE_MS / 1000, ease: EASE_STANDARD }}
      >
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed positions
            key={index}
            data-filled={index < value.length || undefined}
            className={cn(
              "size-3 rounded-full border-2",
              invalid
                ? "border-danger bg-danger"
                : index < value.length
                  ? "border-fg bg-fg"
                  : "border-border-strong bg-transparent",
            )}
          />
        ))}
      </m.div>
      <p className="sr-only" aria-live="polite">
        {value.length} de {PIN_LENGTH} números
      </p>
      {/* One line reserved; a second one grows into the gap, the keypad stays. */}
      <div className="relative h-5 w-full">
        <div className="absolute inset-x-0 top-0 flex items-start justify-center px-2 text-center">
          {status}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-3 [@media(max-height:800px)]:gap-y-2">
        {ROWS.flat().map((key, index) =>
          key === null ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the empty cell
            <span key={`empty-${index}`} aria-hidden="true" />
          ) : (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-label={key === "backspace" ? "Apagar" : undefined}
              onClick={() => press(key)}
              className={cn(
                "flex size-16 [@media(max-height:800px)]:size-12 items-center justify-center rounded-full text-fg text-title-2 tabular-nums",
                "transition-[scale,background-color] duration-100 ease-standard active:scale-95",
                verifying
                  ? "pointer-events-none disabled:opacity-100"
                  : "disabled:opacity-40",
                key === "backspace"
                  ? "bg-transparent text-fg-2 hover:bg-surface-2 [&_svg]:size-6"
                  : "bg-surface-2 hover:bg-surface-3 active:bg-surface-3",
              )}
            >
              {key === "backspace" ? <Delete aria-hidden="true" /> : key}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

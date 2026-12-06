"use client";

import { BellOff } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useId, useRef } from "react";
import {
  EASE_ENTER,
  EASE_EXIT,
  REDUCED_FADE_MS,
} from "@/components/assistant/motion";
import { useRovingRadios } from "@/components/planning/form/pickers";
import {
  HOUR_HIDE_MS,
  HOUR_REVEAL_MS,
} from "@/components/push/assistant-reminder-settings";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_HABIT_REMINDER_HOUR,
  HABIT_REMINDER_HOURS,
  habitReminderWindow,
  isHabitReminderHour,
} from "@/lib/notifications/habit-times";
import { cn } from "@/lib/utils";

/**
 * What the habit screens know about reminders, read on the server; null when
 * the flag notificacoes_push is off (no reminder block at all).
 */
export type HabitReminderAccess = { hasDevice: boolean };

const HOUR_VALUES = HABIT_REMINDER_HOURS.map(String);

/** The habit's hour as the sheet starts it: one not offered reads as off. */
export function initialReminderHour(hour: number | null | undefined) {
  return isHabitReminderHour(hour) ? hour : null;
}

/**
 * "Lembrete" in the habit's sheet: a switch and, when on, the hours of the
 * Assistente's crons as chips (a radiogroup). Without a device, a note says
 * to turn notifications on in Ajustes (text only: the sheet keeps the form).
 */
export function HabitReminderField({
  value,
  onChange,
  hasDevice,
}: {
  value: number | null;
  onChange: (hour: number | null) => void;
  hasDevice: boolean;
}) {
  const ids = useId();
  const reduce = useReducedMotion();
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  // Turning it back on in the same sheet brings the last hour chosen.
  const lastHour = useRef(value ?? DEFAULT_HABIT_REMINDER_HOUR);
  if (value !== null) lastHour.current = value;
  const radios = useRovingRadios(
    HOUR_VALUES,
    value === null ? null : String(value),
    (next) => onChange(Number(next)),
  );
  const on = value !== null;

  return (
    <div className="@container flex flex-col">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span
            id={`${ids}-label`}
            className="text-callout font-semibold text-fg"
          >
            Lembrete
          </span>
          <span id={`${ids}-description`} className="text-caption text-fg-2">
            Um aviso no horário, só nos dias do hábito.
          </span>
        </div>
        <Switch
          checked={on}
          label="Lembrete deste hábito"
          describedBy={`${ids}-description`}
          onCheckedChange={(next) => onChange(next ? lastHour.current : null)}
        />
      </div>
      <AnimatePresence initial={false}>
        {on ? (
          <m.div
            key="hours"
            className="overflow-hidden"
            // As the notices' "Horário" in Ajustes: with reduced motion only
            // the timing changes (the height jumps, the opacity fades).
            initial={{ height: 0, opacity: 0 }}
            animate={{
              height: "auto",
              opacity: 1,
              transition: reduce
                ? { opacity: fade, height: { duration: 0 } }
                : { duration: HOUR_REVEAL_MS / 1000, ease: EASE_ENTER },
            }}
            exit={{
              height: 0,
              opacity: 0,
              transition: reduce
                ? {
                    opacity: fade,
                    height: { duration: 0, delay: fade.duration },
                  }
                : { duration: HOUR_HIDE_MS / 1000, ease: EASE_EXIT },
            }}
          >
            <div className="flex flex-col gap-2 pt-3">
              <div
                role="radiogroup"
                aria-label="Horário do lembrete"
                aria-describedby={`${ids}-window`}
                onKeyDown={radios.onKeyDown}
                className="grid grid-cols-3 gap-2 @min-[30rem]:grid-cols-6"
              >
                {HABIT_REMINDER_HOURS.map((hour, index) => {
                  const selected = hour === value;
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: styled radio; keyboard handled by the group
                    <button
                      key={hour}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChange(hour)}
                      {...radios.bind(index)}
                      className={cn(
                        "flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-control border px-2 py-1.5 text-callout font-semibold tabular-nums transition-[background-color,border-color,color,scale] duration-100 ease-standard active:scale-97 motion-reduce:active:scale-100",
                        selected
                          ? "border-primary bg-primary-soft text-on-primary-soft"
                          : "border-border bg-surface text-fg-2 hover:text-fg",
                      )}
                    >
                      {hour}h
                    </button>
                  );
                })}
              </div>
              <p id={`${ids}-window`} className="text-caption text-fg-2">
                {habitReminderWindow(value ?? lastHour.current)}, se o hábito
                ainda não estiver marcado.
              </p>
              {hasDevice ? null : (
                // Only text: a link would leave the sheet and lose the form.
                <p className="flex items-start gap-2 text-caption text-fg-2">
                  <BellOff
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  Para receber, ative as notificações em Ajustes › Notificações.
                </p>
              )}
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

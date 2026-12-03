"use client";

import { Sprout } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useState } from "react";
import {
  ALL_DONE_PULSE_MS,
  EASE_ENTER,
  EASE_EXIT,
  POP_SPRING,
  REDUCED_FADE_MS,
} from "./motion";

/**
 * The header of "Hábitos de hoje": the title and a line, or "Tudo feito
 * hoje." once every habit of today is done. Both live in one grid cell, so
 * the card keeps its height when one replaces the other; the sprout pops
 * with one pulse (after a change on this screen only). Reduced motion: a
 * crossfade.
 */
export function HabitsTodayHeader({
  titleId,
  allDone,
  subtitle,
}: {
  titleId: string;
  allDone: boolean;
  subtitle: string;
}) {
  const reduce = useReducedMotion() === true;
  const [was, setWas] = useState(allDone);
  const [pulse, setPulse] = useState(0);
  if (was !== allDone) {
    setWas(allDone);
    if (allDone) setPulse((n) => n + 1);
  }
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  return (
    <div className="grid min-w-0 flex-1 [grid-template-areas:'stack']">
      <m.div
        className="flex min-w-0 flex-col [grid-area:stack]"
        animate={{ opacity: allDone ? 0 : 1 }}
        initial={false}
        transition={reduce ? fade : { duration: 0.16, ease: EASE_EXIT }}
        aria-hidden={allDone || undefined}
      >
        <h2 id={titleId} className="text-headline text-fg">
          Hábitos de hoje
        </h2>
        <p className="text-callout text-fg-2">{subtitle}</p>
      </m.div>
      <m.div
        role="status"
        className="flex min-w-0 items-center gap-3 [grid-area:stack]"
        initial={false}
        animate={{ opacity: allDone ? 1 : 0 }}
        transition={
          reduce ? fade : { duration: 0.2, delay: allDone ? 0.08 : 0 }
        }
        aria-hidden={!allDone || undefined}
      >
        <span aria-hidden="true" className="relative flex size-10 shrink-0">
          {pulse > 0 && allDone && !reduce ? (
            <m.span
              key={pulse}
              className="absolute inset-0 rounded-full bg-primary-soft"
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: 1.9, opacity: 0 }}
              transition={{
                duration: ALL_DONE_PULSE_MS / 1000,
                ease: EASE_ENTER,
              }}
            />
          ) : null}
          <m.span
            key={pulse}
            className="relative flex size-10 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
            initial={pulse > 0 && !reduce ? { scale: 0.5, rotate: -20 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={POP_SPRING}
          >
            <Sprout className="size-5" strokeWidth={1.75} />
          </m.span>
        </span>
        {allDone ? (
          <span className="flex min-w-0 flex-col">
            <span className="text-headline text-fg">Tudo feito hoje.</span>
            <span className="text-callout text-fg-2">Bom trabalho.</span>
          </span>
        ) : (
          <span aria-hidden="true" className="flex min-w-0 flex-col invisible">
            <span className="text-headline">Tudo feito hoje.</span>
            <span className="text-callout">Bom trabalho.</span>
          </span>
        )}
      </m.div>
    </div>
  );
}

"use client";

import { Check } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useState } from "react";
import {
  ALL_DONE_PULSE_MS,
  EASE_ENTER,
  EASE_STANDARD,
  POP_SPRING,
  REDUCED_FADE_MS,
  RING_CHANGE_MS,
  RING_GROW_MS,
  ringDashOffset,
} from "./motion";

const SIZE = 44;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/**
 * This week's progress as a 44px ring (the geometry of the goals' Ring):
 * "2/3" in the centre, a check once met. It grows from 0 on first view and
 * follows each change; meeting the week pops the check with one pulse.
 * Reduced motion: the final value at once, the label crossfades.
 */
export function HabitWeekRing({
  done,
  target,
  name,
}: {
  done: number;
  target: number;
  /** The habit, for the spoken label. */
  name: string;
}) {
  const reduce = useReducedMotion() === true;
  const progress = target > 0 ? Math.min(done / target, 1) : 0;
  const met = target > 0 && done >= target;
  const [wasMet, setWasMet] = useState(met);
  const [pulse, setPulse] = useState(0);
  const [grown, setGrown] = useState(false);
  if (wasMet !== met) {
    setWasMet(met);
    if (met) setPulse((n) => n + 1);
  }
  const fade = { duration: REDUCED_FADE_MS / 1000 };
  const offset = ringDashOffset(LENGTH, progress);
  const label = met
    ? `${name}: semana cumprida`
    : `${name}: ${Math.min(done, target)} de ${target} nesta semana`;
  return (
    <div
      role="img"
      aria-label={label}
      className="relative inline-flex size-[44px] shrink-0 items-center justify-center"
    >
      {pulse > 0 && met && !reduce ? (
        <m.span
          key={pulse}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full bg-primary-soft"
          initial={{ scale: 1, opacity: 0.9 }}
          animate={{ scale: 1.6, opacity: 0 }}
          transition={{ duration: ALL_DONE_PULSE_MS / 1000, ease: EASE_ENTER }}
        />
      ) : null}
      <svg
        aria-hidden="true"
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 -rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-surface-2"
        />
        <m.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          className="stroke-primary"
          style={{ opacity: progress > 0 ? 1 : 0 }}
          // Same first frame on server and client; reduced motion: no duration.
          initial={{ strokeDashoffset: LENGTH }}
          animate={{ strokeDashoffset: offset }}
          transition={
            reduce
              ? { duration: 0 }
              : grown
                ? { duration: RING_CHANGE_MS / 1000, ease: EASE_STANDARD }
                : { duration: RING_GROW_MS / 1000, ease: EASE_ENTER }
          }
          // Later changes: shorter, standard easing.
          onAnimationComplete={() => setGrown(true)}
        />
      </svg>
      <span className="relative grid text-micro font-bold text-fg tabular-nums">
        <AnimatePresence initial={false}>
          {met ? (
            <m.span
              key="met"
              className="flex text-primary [grid-area:1/1]"
              initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ opacity: 0, transition: fade }}
              transition={reduce ? fade : POP_SPRING}
            >
              <Check aria-hidden="true" className="size-4" strokeWidth={2.75} />
            </m.span>
          ) : (
            <m.span
              key={`${done}/${target}`}
              aria-hidden="true"
              className="[grid-area:1/1]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={
                reduce ? fade : { duration: 0.16, ease: EASE_STANDARD }
              }
            >
              {Math.min(done, target)}/{target}
            </m.span>
          )}
        </AnimatePresence>
      </span>
    </div>
  );
}
